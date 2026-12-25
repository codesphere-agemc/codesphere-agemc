package club.codesphere.agemc;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.FirebaseApp;

/**
 * Small facts about this APK for the website code (src/mobile/native.js).
 * pushReady: Firebase is set up (google-services.json was present at build
 * time). Without it, asking the push plugin for a token would crash the app.
 */
@CapacitorPlugin(name = "CodeSphereNative")
public class CodeSphereNativePlugin extends Plugin {

    @PluginMethod
    public void info(PluginCall call) {
        JSObject result = new JSObject();
        boolean pushReady;
        try {
            pushReady = !FirebaseApp.getApps(getContext()).isEmpty();
        } catch (Throwable error) {
            pushReady = false;
        }
        result.put("pushReady", pushReady);
        call.resolve(result);
    }
}
