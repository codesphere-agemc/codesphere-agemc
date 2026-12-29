// Phone notifications for signed-in members. They need only Android's own
// notification permission: the app checks the server for new notifications in
// the background (NotificationCheck.java). If the APK was built with Firebase,
// the server pushes them instead (utils/push.js), which is faster.
import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { apiRequest } from '../lib/api';
import { openUserStream } from '../lib/realtime';
import { SITE_URL } from '../lib/platform';
import { CodeSphereNative, nativeInfo } from './native';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const TOKEN_KEY = 'codesphere_push_token';
let listening = false;
let closeStream = null;

// Asks for the permission the first time (Android 13+ shows a dialog).
async function allowed() {
  let { receive } = await PushNotifications.checkPermissions();
  if (receive === 'prompt' || receive === 'prompt-with-rationale') ({ receive } = await PushNotifications.requestPermissions());
  return receive === 'granted';
}

async function startBackgroundCheck(member) {
  if (!(await allowed())) return;
  const token = localStorage.getItem('codesphere_token');
  if (!token) return; // signed out while the dialog was open
  await CodeSphereNative.startNotificationCheck({ api: API_URL, site: SITE_URL, token, member });
  // While the app is open, show new notifications at once.
  closeStream?.();
  closeStream = openUserStream(() => CodeSphereNative.checkNotificationsNow().catch(() => {}));
}

async function sendToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
  const info = await App.getInfo().catch(() => ({}));
  await apiRequest('/app/devices', {
    method: 'POST',
    body: JSON.stringify({ token, platform: 'android', appVersion: info.version || '' }),
  }).catch(() => {});
}

// member: the signed-in member's id. onOpen(link) runs when a pushed
// notification is tapped; the background check opens a normal site link.
export async function startPush(member, onOpen) {
  const { pushReady, backgroundCheck } = await nativeInfo();
  if (!pushReady) {
    if (backgroundCheck) await startBackgroundCheck(member);
    return;
  }

  if (!listening) {
    listening = true;
    PushNotifications.addListener('registration', ({ value }) => sendToken(value));
    PushNotifications.addListener('registrationError', (error) => console.warn('Push registration failed:', error?.error));
    PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const link = notification?.data?.link;
      if (link && link.startsWith('/')) onOpen(link);
    });
  }

  if (!(await allowed())) return;

  await PushNotifications.createChannel({
    id: 'updates',
    name: 'CodeSphere updates',
    description: 'Announcements, events, race updates and replies',
    importance: 4,
    visibility: 1,
  }).catch(() => {});
  await PushNotifications.register();
}

// Signing out: stop pushes to this phone for that member. Needs the old
// sign-in token, so it runs before it is cleared.
export function forgetDevice(authToken) {
  closeStream?.();
  closeStream = null;
  CodeSphereNative.stopNotificationCheck().catch(() => {}); // older APKs don't have it
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token || !authToken) return;
  fetch(`${API_URL}/app/devices`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({ token }),
    keepalive: true,
  }).catch(() => {});
}
