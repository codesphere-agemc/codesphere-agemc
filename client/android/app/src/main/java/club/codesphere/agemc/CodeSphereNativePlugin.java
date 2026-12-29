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
 * security: this APK has app lock and fingerprint sign-in (PhoneSecurity).
 */
@CapacitorPlugin(name = "CodeSphereNative")
public class CodeSphereNativePlugin extends Plugin {

    @Override
    public void load() {
        PhoneSecurity.applyAppLock(getActivity());
    }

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
        result.put("security", true);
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

    // ---- App lock and fingerprint sign-in ----

    @PluginMethod
    public void securityInfo(PluginCall call) {
        JSObject result = new JSObject();
        result.put("screenLock", PhoneSecurity.hasScreenLock(getContext()));
        result.put("fingerprint", PhoneSecurity.hasFingerprint(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void unlock(PluginCall call) {
        String title = call.getString("title", "Unlock CodeSphere");
        getActivity().runOnUiThread(() -> PhoneSecurity.unlock(getActivity(), title, answer(call, null)));
    }

    @PluginMethod
    public void setAppLock(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            PhoneSecurity.setAppLock(getActivity(), on);
            call.resolve();
        });
    }

    @PluginMethod
    public void saveSignIn(PluginCall call) {
        String token = call.getString("token", "");
        if (token.isEmpty()) {
            call.reject("token is required.");
            return;
        }
        try {
            PhoneSecurity.save(getContext(), token, Boolean.TRUE.equals(call.getBoolean("newKey", false)));
            call.resolve();
        } catch (Exception error) {
            call.reject("The sign-in couldn't be saved.", "failed", error);
        }
    }

    @PluginMethod
    public void readSignIn(PluginCall call) {
        String title = call.getString("title", "Sign in to CodeSphere");
        getActivity().runOnUiThread(() -> PhoneSecurity.read(getActivity(), title, answer(call, "token")));
    }

    @PluginMethod
    public void clearSignIn(PluginCall call) {
        PhoneSecurity.clear(getContext());
        call.resolve();
    }

    private static PhoneSecurity.Result answer(PluginCall call, String key) {
        return new PhoneSecurity.Result() {
            @Override
            public void done(String value) {
                JSObject result = new JSObject();
                if (key != null) result.put(key, value);
                call.resolve(result);
            }

            @Override
            public void failed(String code, String message) {
                call.reject(message, code);
            }
        };
    }
}
