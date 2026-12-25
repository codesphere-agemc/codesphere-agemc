#!/usr/bin/env bash
# Install the APK on the running emulator and check the basics.
# Usage: android-smoke.sh <apk> <output-folder>
set -u
APK="$1"; OUT="$2"; PKG=club.codesphere.agemc
mkdir -p "$OUT"
fail=0
shot() { adb exec-out screencap -p > "$OUT/$1.png"; echo "screenshot: $1"; }
alive() { [ -n "$(adb shell pidof $PKG | tr -d '\r')" ]; }

adb install -r "$APK" || exit 1
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"
sleep 30
shot 01-start
alive || { echo "FAIL: app is not running after start"; fail=1; }

# A website link opens inside the app.
adb shell am start -W -a android.intent.action.VIEW -d "https://codesphereagemc.vercel.app/leaderboard" "$PKG"
sleep 15
shot 02-deep-link-leaderboard
alive || { echo "FAIL: app closed after opening a link"; fail=1; }

# Back goes to the previous page; on home a single press must not exit.
adb shell input keyevent KEYCODE_BACK
sleep 4
shot 03-after-back
adb shell am start -W -n "$PKG/.MainActivity"
sleep 3
adb shell input keyevent KEYCODE_BACK
sleep 2
shot 04-home-one-back
alive || { echo "FAIL: one back press on home closed the app"; fail=1; }

# Offline banner.
adb shell svc wifi disable; adb shell svc data disable
sleep 6
shot 05-offline
adb shell svc wifi enable; adb shell svc data enable
sleep 4

adb logcat -d > "$OUT/logcat.txt"
if grep -E "FATAL EXCEPTION|AndroidRuntime: Process: $PKG" "$OUT/logcat.txt"; then
  echo "FAIL: the app crashed (see logcat.txt)"; fail=1
fi
grep -iE "Capacitor|chromium.*Uncaught" "$OUT/logcat.txt" | grep -iE "error|uncaught" | head -40 > "$OUT/js-errors.txt" || true
echo "JS errors (first 40):"; cat "$OUT/js-errors.txt"
exit $fail
