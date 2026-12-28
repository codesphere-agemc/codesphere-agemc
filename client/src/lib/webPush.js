// Notifications on this phone or computer through the browser's own permission
// (Web Push). The Android app has its own version in src/mobile/push.js.
import { apiRequest } from './api';
import { isApp } from './platform';

const WORKER = '/push-sw.js';
const ON_KEY = 'codesphere_push_on'; // this member turned notifications on here
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const supported = () => !isApp() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// iPhones and iPads only allow notifications after "Add to Home Screen".
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const remember = (on) => {
  try {
    if (on) localStorage.setItem(ON_KEY, '1');
    else localStorage.removeItem(ON_KEY);
  } catch { /* Storage is off. */ }
};
const wasOn = () => {
  try {
    return localStorage.getItem(ON_KEY) === '1';
  } catch {
    return false;
  }
};

async function currentSubscription() {
  if (!supported()) return null;
  const registration = await navigator.serviceWorker.getRegistration(WORKER);
  return registration ? registration.pushManager.getSubscription() : null;
}

const save = (subscription) => apiRequest('/notifications/push/subscription', {
  method: 'POST',
  body: JSON.stringify(subscription),
});

/** 'on', 'off', 'blocked', 'needs-home-screen' or 'unsupported'. */
export async function pushStatus() {
  if (isApp()) return 'unsupported';
  if (!supported()) return isApple() ? 'needs-home-screen' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const subscription = await currentSubscription().catch(() => null);
  return subscription && Notification.permission === 'granted' ? 'on' : 'off';
}

const toBytes = (base64url) => {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
};

// Call from a tap: browsers only show the permission box then.
export async function turnOnPush() {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return pushStatus();
  await navigator.serviceWorker.register(WORKER);
  const registration = await navigator.serviceWorker.ready;
  const key = toBytes((await apiRequest('/notifications/push/key')).publicKey);
  // Start clean: a subscription made with another key can't be reused.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  try {
    await save(subscription);
  } catch (error) {
    await subscription.unsubscribe().catch(() => {});
    throw error;
  }
  remember(true);
  return 'on';
}

export async function turnOffPush() {
  remember(false);
  const subscription = await currentSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  // If this fails, the server drops the row itself on the next send.
  await apiRequest('/notifications/push/subscription', {
    method: 'DELETE',
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  }).catch(() => {});
}

export const sendTestPush = () => apiRequest('/notifications/push/test', { method: 'POST' });

// After sign-in or on load: this device's notifications belong to this member.
export async function refreshSubscription() {
  try {
    const subscription = await currentSubscription();
    if (!supported() || Notification.permission !== 'granted') return;
    if (subscription) {
      await save(subscription);
      remember(true);
    } else if (wasOn()) await turnOnPush(); // the browser dropped it: no question needed
  } catch {
    // Not important enough to disturb the page; it is tried on the next load.
  }
}

// Signing out: the next person on this device must not see this member's
// notifications. If the server can't be told, the browser stops them itself.
export async function forgetBrowser(authToken) {
  let subscription = null;
  remember(false);
  try {
    subscription = await currentSubscription();
    if (!subscription) return;
    const response = await fetch(`${API_URL}/notifications/push/subscription`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
      keepalive: true,
    });
    if (!response.ok) await subscription.unsubscribe();
  } catch {
    await subscription?.unsubscribe().catch(() => {});
  }
}
