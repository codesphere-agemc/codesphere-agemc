package club.codesphere.agemc;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Small facts about this APK for the website code (src/mobile/native.js).
 * pushReady: Firebase is set up (google-services.json was present at build
 * time). Without it, asking the push plugin for a token would crash the app.
 * The google-services Gradle plugin writes the google_app_id string only when
 * that file exists, and Firebase starts itself only when it finds that string,
 * so checking for it needs no Firebase classes here (the push plugin keeps
 * them private to itself).
 * backgroundCheck: this APK can show notifications without Firebase
 * (NotificationCheck).
 */
@CapacitorPlugin(name = "CodeSphereNative")
public class CodeSphereNativePlugin extends Plugin {

    @PluginMethod
    public void info(PluginCall call) {
        JSObject result = new JSObject();
        boolean pushReady;
        try {
            int id = getContext().getResources()
                .getIdentifier("google_app_id", "string", getContext().getPackageName());
            pushReady = id != 0;
        } catch (Throwable error) {
            pushReady = false;
        }
        result.put("pushReady", pushReady);
        result.put("backgroundCheck", true);
        call.resolve(result);
    }

    @PluginMethod
    public void startNotificationCheck(PluginCall call) {
        String api = call.getString("api", "");
        String token = call.getString("token", "");
        if (api.isEmpty() || token.isEmpty()) {
            call.reject("api and token are required.");
            return;
        }
        NotificationCheck.start(getContext(), api, call.getString("site", ""), token, call.getString("member", ""));
        call.resolve();
    }

    @PluginMethod
    public void checkNotificationsNow(PluginCall call) {
        NotificationCheck.now(getContext());
        call.resolve();
    }

    @PluginMethod
    public void stopNotificationCheck(PluginCall call) {
        NotificationCheck.stop(getContext());
        call.resolve();
    }
}
