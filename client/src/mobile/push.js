// Phone push notifications (Firebase Cloud Messaging) for signed-in members.
// The server sends one for every in-app notification (utils/push.js).
import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { apiRequest } from '../lib/api';
import { nativeInfo } from './native';

const TOKEN_KEY = 'codesphere_push_token';
let listening = false;

async function sendToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
  const info = await App.getInfo().catch(() => ({}));
  await apiRequest('/app/devices', {
    method: 'POST',
    body: JSON.stringify({ token, platform: 'android', appVersion: info.version || '' }),
  }).catch(() => {});
}

// Ask once for permission (Android 13+ shows a dialog), then register.
// onOpen(link) runs when a notification is tapped.
export async function startPush(onOpen) {
  const { pushReady } = await nativeInfo();
  if (!pushReady) return;

  if (!listening) {
    listening = true;
    PushNotifications.addListener('registration', ({ value }) => sendToken(value));
    PushNotifications.addListener('registrationError', (error) => console.warn('Push registration failed:', error?.error));
    PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const link = notification?.data?.link;
      if (link && link.startsWith('/')) onOpen(link);
    });
  }

  let { receive } = await PushNotifications.checkPermissions();
  if (receive === 'prompt' || receive === 'prompt-with-rationale') ({ receive } = await PushNotifications.requestPermissions());
  if (receive !== 'granted') return;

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
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token || !authToken) return;
  const base = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  fetch(`${base}/app/devices`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({ token }),
    keepalive: true,
  }).catch(() => {});
}
