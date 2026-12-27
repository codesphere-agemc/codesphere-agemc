# CodeSphere Android app

The app is the website wrapped with [Capacitor](https://capacitorjs.com). There
is one codebase: `client/`. Almost everything is ordinary React code; the
Android project in `client/android/` only adds what a website can't do.

| What | Where |
| --- | --- |
| App id (never change it) | `club.codesphere.agemc` |
| Native version (APK) | `client/app-native.json` |
| Capacitor settings | `client/capacitor.config.json` |
| App-only React code | `client/src/mobile/` (lazy-loaded, never on the website) |
| Site address used by the app | `SITE_URL` in `client/src/lib/seo.js` |
| App copy + live-update zip | `client/scripts/build-app.mjs` (runs in `npm run build`) |
| Notifications without Firebase | `client/android/app/src/main/java/club/codesphere/agemc/NotificationCheck.java` |
| Native helper (push readiness) | `client/android/app/src/main/java/club/codesphere/agemc/CodeSphereNativePlugin.java` |
| App lock and fingerprint sign-in | `client/android/app/src/main/java/club/codesphere/agemc/PhoneSecurity.java`, `client/src/mobile/{appLock,fingerprint}.js` |
| Server: updates and push | `server/routes/appRoutes.js`, `server/utils/{appRelease,fcm,push}.js` |
| Workflows | `.github/workflows/android-ci.yml`, `.github/workflows/android-release.yml` |

## How updates reach phones

1. **Website changes (most changes)**: every Vercel deploy publishes
   `/app-bundle/latest.json` and a zip of the app copy. The app checks when it
   opens, when it comes back, and every 10 minutes while open. It downloads in the
   background, checks the SHA-256 and switches **without a tap**: at once if the
   app has just opened and hasn't been touched, otherwise when the member leaves
   the app. Until then **Update ready** offers **Update now**. On tests, editors
   and forms (`BUSY_PAGE` in `client/src/mobile/liveUpdate.js`), or
   after typing in any box or choosing a file, it never switches by itself;
   it waits until the member leaves that page. Phones with Data Saver on don't
   download updates. If a new build doesn't start within 10 seconds the updater
   plugin goes back to the previous build by itself.
2. **Native changes** (a new Capacitor plugin, permissions, icon, Capacitor or
   Android upgrade): need a new APK. Members see **Update available** in the
   app and get a push notification; Update opens the APK in the browser and
   Android installs it over the old one.

### When a website change needs native code

If React code starts using a plugin or native feature that older APKs don't
have, set `minNativeForWeb` in `client/app-native.json` to the new APK's
`versionCode` **in the same PR**. Live updates are then held back from older
APKs (they keep their current build until they install the new APK). To force
everyone onto the new APK, set `APP_MIN_VERSION_CODE` on the server.

## Releasing a new APK

1. In `client/app-native.json`: `versionCode` + 1 (always; never reuse one),
   a new `versionName` (e.g. `1.1.0`) and `releaseNotes` (members read them in
   the app).
2. Merge to `main`. `Android release` sees a version without a release, then
   builds, signs and publishes `CodeSphere.apk` and `android.json` on GitHub
   Releases with the tag `app-v1.1.0`.
3. With the `APP_RELEASE_SECRET` secret set, it also calls
   `POST /api/app/released` so every phone gets one notification. The /app page
   and the app's update card pick it up within 10 minutes either way.

Android doesn't let an app install an APK silently: members tap **Update** and
confirm. A change to native code without a new version in `app-native.json`
releases nothing.

Pushing an annotated `app-v*` tag by hand still works (its message becomes the
release notes). The tag must be `app-v` + `versionName`, or the workflow stops.

**Launch day:** /app says "Coming soon" and shows no download, even after a release,
until `APP_COMING_SOON` in `client/src/lib/appStatus.js` is set to `false`.

## One-time setup

### GitHub secrets (Settings > Secrets and variables > Actions)

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 codesphere-release.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `codesphere` |
| `ANDROID_KEY_PASSWORD` | the key password |
| `GOOGLE_SERVICES_JSON` | optional: the Firebase `google-services.json` (as-is or base64) |
| `APP_RELEASE_SECRET` | any long random string, same as on Render |

Optional repository variable `VITE_API_URL` (defaults to the Render API).

### Render environment

`FIREBASE_SERVICE_ACCOUNT` (service-account JSON or base64), `APP_RELEASE_SECRET`,
optionally `APP_MIN_VERSION_CODE`. See `server/.env.example`.

### Notifications and staying signed in

Phone notifications need only Android's own notification permission. The app
asks the server for new ones about every 15 minutes, also when it is closed
(`NotificationCheck.java`), and at once while it is open. Android decides the
exact time: with battery saving on, or if the app is rarely opened, it can take
much longer. On Xiaomi, Redmi and POCO phones, members should turn on
**Autostart** for CodeSphere and set its battery saver to **No restrictions**.

If a check fails (server asleep, no internet), it is tried again after about 30
seconds, then 1 and 2 minutes. `CodeSphereApp.java` leaves timed checks to
Android's job scheduler, because Android blocks the internet for apps in the
background. Failures are in the phone's log: `adb logcat -s NotificationCheck`.

A sign-in in the app lasts 90 days and is renewed whenever the app is used
(`server/utils/tokens.js`). The password is never saved by the app. Changing it
signs out every device.

Members who used the app in the last 14 days get two daily reminders, unless they
have already done it: the aptitude challenge at 9 AM and the daily bug at 6 PM
(`server/utils/practiceReminders.js`). Each can be turned off in the bell's settings.

### App lock and fingerprint sign-in

Both are off until a member turns them on in **My Account > App security**.

- **App lock** asks for the phone's fingerprint, face, PIN, pattern or password
  when the app opens and after a minute away. It hides the app's screen; it
  doesn't encrypt what the app has stored.
- **Fingerprint sign-in** lets a member who signed out back in without the
  password. The app keeps the 90-day sign-in token encrypted with a key that
  only a fingerprint scan can use. It stops working, and the password is needed
  once, when the password changes, a fingerprint is added to the phone, or the
  app hasn't been used for 90 days.

APKs older than 1.1.0 say "Update the CodeSphere app" there; `nativeInfo()`
reports `security`, so `minNativeForWeb` didn't need raising.

### Firebase (optional: instant notifications)

Only needed if notifications must arrive within seconds while the app is closed.


1. <https://console.firebase.google.com> > Add project (Analytics not needed).
2. Add app > Android, package name `club.codesphere.agemc`. Download
   `google-services.json` and store it as the `GOOGLE_SERVICES_JSON` secret
   (it can also be committed to `client/android/app/`; it isn't secret).
3. Project settings > Service accounts > Generate new private key. Put the
   JSON in Render as `FIREBASE_SERVICE_ACCOUNT`. Never commit this one.

APKs built without `google-services.json` use the background check above.

## The signing key

Every APK must be signed with the **same key forever**; with another key
Android refuses the update. The key (`codesphere-release.jks`, alias
`codesphere`) and its passwords are kept by the maintainers with **two
backups** (e.g. a private cloud folder and a USB drive). Never commit it.
Its SHA-256 fingerprint is in `client/public/.well-known/assetlinks.json`,
which lets `codesphereagemc.vercel.app` links open in the app.

## Local development

Needs JDK 21 and the Android SDK (Android Studio installs both).

```
cd client
npm run app:sync          # build the website, copy it into android/, sync plugins
npx cap open android      # open in Android Studio, Run on a phone or emulator
```

For a signed local build, create the untracked `client/android/keystore.properties`:
```
ANDROID_KEYSTORE_PATH=C:/path/to/codesphere-release.jks
ANDROID_KEYSTORE_PASSWORD=...
ANDROID_KEY_ALIAS=codesphere
ANDROID_KEY_PASSWORD=...
```

Inside the app, `isApp()` (`client/src/lib/platform.js`) is true. Use
`siteOrigin()` for links people share, `mediaUrl()` for big media (videos and
music aren't packed into the app), and `saveFile()` for downloads.

## Keeping it healthy for years

- **Once a year**: upgrade Capacitor and plugins together
  (`npm i @capacitor/core@latest @capacitor/cli@latest @capacitor/android@latest` and the
  `@capacitor/*` plugins), run `npx cap sync android`, follow the Capacitor
  upgrade guide for `android/` changes, then release a new APK. Android
  raises its target level every year; staying current keeps installs working.
- **Changing the domain**: update `SITE_URL` (`client/src/lib/seo.js`), the
  intent filter host in `client/android/app/src/main/AndroidManifest.xml`,
  then release an APK. Keep the old domain redirecting until most phones have
  updated (the old APK still fetches live updates from the old address).
- **Android CI** runs the APK on an emulator for every PR that touches the
  app and keeps screenshots as artifacts: look at them before releasing.
- The updater plugin runs in self-hosted mode: `updateUrl`, `statsUrl` and
  `channelUrl` are empty, so the app never talks to Capgo's servers.
