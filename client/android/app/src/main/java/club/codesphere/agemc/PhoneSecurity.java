package club.codesphere.agemc;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricManager.Authenticators;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.spec.MGF1ParameterSpec;
import java.security.spec.X509EncodedKeySpec;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.OAEPParameterSpec;
import javax.crypto.spec.PSource;
import javax.crypto.spec.SecretKeySpec;

/**
 * App lock and fingerprint sign-in (src/mobile/appLock.js, fingerprint.js).
 *
 * App lock: asks for the phone's own fingerprint, face, PIN, pattern or password.
 *
 * Fingerprint sign-in: keeps the member's sign-in token (never the password)
 * encrypted. The key pair lives in Android's keystore: anyone can encrypt with
 * the public half, so a renewed token is saved without asking, but the private
 * half works only right after a fingerprint scan. Adding a new fingerprint to
 * the phone destroys the key, so the member signs in with the password again.
 */
final class PhoneSecurity {

    /** code: cancelled, unavailable, changed (saved sign-in is gone) or failed. */
    interface Result {
        void done(String value);
        void failed(String code, String message);
    }

    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String KEY = "codesphere_sign_in";
    private static final String STORE = "codesphere_security";
    private static final String SAVED = "sign_in";
    private static final String APP_LOCK = "app_lock";

    private static final int SCREEN_LOCK = Authenticators.BIOMETRIC_WEAK | Authenticators.DEVICE_CREDENTIAL;
    // Keystore keys accept only sensors Android rates "strong".
    private static final int FINGERPRINT = Authenticators.BIOMETRIC_STRONG;

    private PhoneSecurity() {}

    private static SharedPreferences store(Context context) {
        return context.getSharedPreferences(STORE, Context.MODE_PRIVATE);
    }

    static boolean hasScreenLock(Context context) {
        return BiometricManager.from(context).canAuthenticate(SCREEN_LOCK) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    static boolean hasFingerprint(Context context) {
        return BiometricManager.from(context).canAuthenticate(FINGERPRINT) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    // ---- App lock ----

    static void unlock(FragmentActivity activity, String title, Result result) {
        if (!hasScreenLock(activity)) {
            result.failed("unavailable", "This phone has no screen lock.");
            return;
        }
        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setAllowedAuthenticators(SCREEN_LOCK)
            .setConfirmationRequired(false)
            .build();
        prompt(activity, result, (scanned) -> result.done("")).authenticate(info);
    }

    /** With the lock on, the app's contents are also hidden in the recent apps list (Android 13+). */
    static void setAppLock(Activity activity, boolean on) {
        store(activity).edit().putBoolean(APP_LOCK, on).apply();
        applyAppLock(activity);
    }

    static void applyAppLock(Activity activity) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            activity.setRecentsScreenshotEnabled(!store(activity).getBoolean(APP_LOCK, false));
        }
    }

    // ---- Fingerprint sign-in ----

    /** newKey: turning it on. Otherwise only replaces the token that is already saved. */
    static void save(Context context, String token, boolean newKey) throws Exception {
        if (newKey) createKey();
        KeyStore keys = keystore();
        if (!keys.containsAlias(KEY)) throw new IllegalStateException("Fingerprint sign-in is off.");

        KeyGenerator generator = KeyGenerator.getInstance("AES");
        generator.init(256);
        SecretKey once = generator.generateKey();
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(Cipher.ENCRYPT_MODE, once);
        byte[] text = aes.doFinal(token.getBytes(StandardCharsets.UTF_8));

        // A copy of the public key outside the keystore: encrypting needs no fingerprint.
        byte[] encoded = keys.getCertificate(KEY).getPublicKey().getEncoded();
        PublicKey publicKey = KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(encoded));
        Cipher rsa = Cipher.getInstance("RSA/ECB/OAEPPadding");
        rsa.init(Cipher.ENCRYPT_MODE, publicKey, oaep());
        byte[] wrapped = rsa.doFinal(once.getEncoded());

        store(context).edit().putString(SAVED, encode(wrapped) + "." + encode(aes.getIV()) + "." + encode(text)).apply();
    }

    static void read(FragmentActivity activity, String title, Result result) {
        String saved = store(activity).getString(SAVED, null);
        if (saved == null) {
            result.failed("changed", "No sign-in is saved on this phone.");
            return;
        }
        Cipher rsa;
        try {
            PrivateKey privateKey = (PrivateKey) keystore().getKey(KEY, null);
            if (privateKey == null) { // e.g. app data restored on another phone
                clear(activity);
                result.failed("changed", "The saved sign-in can't be used any more.");
                return;
            }
            rsa = Cipher.getInstance("RSA/ECB/OAEPPadding");
            rsa.init(Cipher.DECRYPT_MODE, privateKey, oaep());
        } catch (KeyPermanentlyInvalidatedException error) {
            clear(activity);
            result.failed("changed", "The fingerprints on this phone have changed.");
            return;
        } catch (Exception error) {
            result.failed("failed", String.valueOf(error.getMessage()));
            return;
        }
        if (!hasFingerprint(activity)) {
            result.failed("unavailable", "No fingerprint is set up on this phone.");
            return;
        }

        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setNegativeButtonText("Cancel")
            .setAllowedAuthenticators(FINGERPRINT)
            .setConfirmationRequired(false)
            .build();
        prompt(activity, result, (scanned) -> {
            try {
                String[] parts = saved.split("\\.");
                byte[] once = scanned.getCryptoObject().getCipher().doFinal(decode(parts[0]));
                Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
                aes.init(Cipher.DECRYPT_MODE, new SecretKeySpec(once, "AES"), new GCMParameterSpec(128, decode(parts[1])));
                result.done(new String(aes.doFinal(decode(parts[2])), StandardCharsets.UTF_8));
            } catch (Exception error) {
                result.failed("failed", String.valueOf(error.getMessage()));
            }
        }).authenticate(info, new BiometricPrompt.CryptoObject(rsa));
    }

    static void clear(Context context) {
        store(context).edit().remove(SAVED).apply();
        try {
            keystore().deleteEntry(KEY);
        } catch (Exception ignored) {
            // Without the saved text the key opens nothing.
        }
    }

    private static void createKey() throws Exception {
        KeyGenParameterSpec.Builder spec = new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(2048)
            .setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA1)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP)
            .setUserAuthenticationRequired(true) // for every single use
            .setInvalidatedByBiometricEnrollment(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            spec.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
        }
        KeyPairGenerator generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, KEYSTORE);
        generator.initialize(spec.build());
        generator.generateKeyPair();
    }

    private static KeyStore keystore() throws Exception {
        KeyStore keys = KeyStore.getInstance(KEYSTORE);
        keys.load(null);
        return keys;
    }

    // Android's keystore uses SHA-1 inside OAEP's mask, so both sides must say so.
    private static OAEPParameterSpec oaep() {
        return new OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT);
    }

    private static String encode(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.NO_WRAP);
    }

    private static byte[] decode(String text) {
        return Base64.decode(text, Base64.NO_WRAP);
    }

    private interface Scanned {
        void run(BiometricPrompt.AuthenticationResult scanned);
    }

    private static BiometricPrompt prompt(FragmentActivity activity, Result result, Scanned onScanned) {
        return new BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult scanned) {
                onScanned.run(scanned);
            }

            // A finger that isn't recognised doesn't end up here: Android lets them try again.
            @Override
            public void onAuthenticationError(int error, @NonNull CharSequence message) {
                String code;
                switch (error) {
                    case BiometricPrompt.ERROR_USER_CANCELED:
                    case BiometricPrompt.ERROR_NEGATIVE_BUTTON:
                    case BiometricPrompt.ERROR_CANCELED:
                        code = "cancelled";
                        break;
                    case BiometricPrompt.ERROR_NO_BIOMETRICS:
                    case BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL:
                    case BiometricPrompt.ERROR_HW_NOT_PRESENT:
                        code = "unavailable";
                        break;
                    default:
                        code = "failed";
                }
                result.failed(code, message.toString());
            }
        });
    }
}
