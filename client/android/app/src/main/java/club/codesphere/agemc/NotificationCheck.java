package club.codesphere.agemc;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Phone notifications without Firebase. Android runs this about every 15
 * minutes (its shortest allowed interval), also when the app is closed: it
 * asks the server for the member's notifications and shows the new ones.
 * Started and stopped from src/mobile/push.js through CodeSphereNativePlugin.
 */
public class NotificationCheck extends Worker {

    private static final String PREFS = "notification_check";
    private static final String PERIODIC = "notification-check";
    private static final String ONCE = "notification-check-now";
    private static final String CHANNEL = "updates";
    private static final int MAX_SHOWN = 5;
    private static final int MAX_RETRIES = 3;
    private static final String TAG = "NotificationCheck";

    public NotificationCheck(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static Constraints online() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    /** Check for this member from now on. A new member starts fresh: old notifications aren't shown again. */
    static void start(Context context, String api, String site, String token, String member) {
        SharedPreferences saved = prefs(context);
        SharedPreferences.Editor edit = saved.edit().putString("api", api).putString("site", site).putString("token", token);
        if (!member.equals(saved.getString("member", ""))) edit.putString("member", member).remove("last");
        edit.commit();
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            PERIODIC,
            ExistingPeriodicWorkPolicy.KEEP,
            new PeriodicWorkRequest.Builder(NotificationCheck.class, 15, TimeUnit.MINUTES).setConstraints(online()).build()
        );
        now(context);
    }

    /** Check right away, e.g. when the open app hears about a new notification. */
    static void now(Context context) {
        WorkManager.getInstance(context).enqueueUniqueWork(
            ONCE,
            ExistingWorkPolicy.APPEND_OR_REPLACE,
            new OneTimeWorkRequest.Builder(NotificationCheck.class).setConstraints(online()).addTag(ONCE).build()
        );
    }

    /** Signed out: forget the member and clear what is on screen. */
    static void stop(Context context) {
        prefs(context).edit().clear().commit();
        WorkManager.getInstance(context).cancelUniqueWork(PERIODIC);
        WorkManager.getInstance(context).cancelUniqueWork(ONCE);
        context.getSystemService(NotificationManager.class).cancelAll();
    }

    @NonNull
    @Override
    public Result doWork() {
        // The timer and "check now" may run together; one at a time, or a
        // notification could be shown twice.
        synchronized (NotificationCheck.class) {
            return check();
        }
    }

    private Result check() {
        Context context = getApplicationContext();
        SharedPreferences saved = prefs(context);
        String api = saved.getString("api", "");
        String token = saved.getString("token", "");
        if (api.isEmpty() || token.isEmpty()) return Result.success();

        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(api + "/notifications?limit=15").openConnection();
            // The server may be asleep and need a while to start.
            connection.setConnectTimeout(30000);
            connection.setReadTimeout(60000);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            int status = connection.getResponseCode();
            if (status == 401) {
                // The sign-in ended. Checking starts again at the next sign-in.
                WorkManager.getInstance(context).cancelUniqueWork(PERIODIC);
                return Result.success();
            }
            if (status == 429 || status >= 500) return retryOrWait("server answered " + status);
            if (status != 200) {
                Log.w(TAG, "Check failed: server answered " + status);
                return Result.success();
            }
            JSONArray items = new JSONObject(read(connection.getInputStream())).getJSONArray("items");
            // Signed out, or someone else signed in, while waiting for the server.
            if (!token.equals(saved.getString("token", ""))) return Result.success();
            showNew(context, saved, items);
            return Result.success();
        } catch (IOException | JSONException error) {
            return retryOrWait(error.getClass().getSimpleName()); // offline or a bad answer
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    // Android tries again after about 30 seconds, then 1 and 2 minutes. After
    // that the next regular check takes over. A "check now" never retries: the
    // next "check now" would have to wait behind it.
    private Result retryOrWait(String reason) {
        boolean retry = !getTags().contains(ONCE) && getRunAttemptCount() < MAX_RETRIES;
        Log.w(TAG, "Check failed: " + reason + (retry ? ", trying again soon" : ", waiting for the next check"));
        return retry ? Result.retry() : Result.success();
    }

    private static String read(InputStream input) throws IOException {
        try (InputStream in = input) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n = in.read(buffer); n != -1; n = in.read(buffer)) out.write(buffer, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    // Items come newest first. createdAt is always UTC in one format, so the
    // text compares in time order.
    private static void showNew(Context context, SharedPreferences saved, JSONArray items) throws JSONException {
        String last = saved.getString("last", null);
        String newest = items.length() > 0 ? items.getJSONObject(0).getString("createdAt") : "";
        if (last != null) {
            int count = 0;
            while (count < items.length() && items.getJSONObject(count).getString("createdAt").compareTo(last) > 0) count++;
            for (int i = Math.min(count, MAX_SHOWN) - 1; i >= 0; i--) {
                JSONObject item = items.getJSONObject(i);
                if (!item.optBoolean("read")) show(context, saved.getString("site", ""), item);
            }
        }
        // First check: only remember where we are.
        if (last == null || newest.compareTo(last) > 0) saved.edit().putString("last", newest).commit();
    }

    private static void show(Context context, String site, JSONObject item) {
        if (Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "CodeSphere updates", NotificationManager.IMPORTANCE_HIGH));

        // Tapping opens the page in the app, the same way a website link does.
        String link = item.optString("link");
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(site + (link.startsWith("/") ? link : "/")), context, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        int id = item.optString("_id").hashCode();
        PendingIntent tap = PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        String body = item.optString("body");
        manager.notify(id, new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_codesphere)
            .setColor(ContextCompat.getColor(context, R.color.notification_color))
            .setContentTitle(item.optString("title", "CodeSphere"))
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(tap)
            .setAutoCancel(true)
            .build());
    }
}
