// Live updates: new website builds reach the app without a new APK.
// Every website deploy publishes /app-bundle/latest.json and a zip of the app
// copy (scripts/build-app.mjs). The app downloads a newer zip in the
// background, checks its SHA-256, and shows "Update ready" (AppUpdateCard).
// Without a tap it switches on the next start, or when it comes back after a
// while in the background. If a new build doesn't
// report itself working within 10 s (notifyAppReady), the updater plugin goes
// back to the last good build by itself.
import { App } from '@capacitor/app';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { SITE_URL } from '../lib/platform';

const LATEST_URL = `${SITE_URL}/app-bundle/latest.json`;
const CHECK_EVERY_MS = 30 * 60 * 1000; // at most every 30 minutes
const APPLY_AFTER_HIDDEN_MS = 10 * 60 * 1000; // swap only after 10 min away

let checking = null;
let lastCheck = 0;
let pendingId = null;
let hiddenAt = 0;
let ready = null; // { id, build } once a newer build is downloaded
const readyListeners = new Set();

// Calls back with the downloaded build, now or as soon as there is one.
export function onUpdateReady(listener) {
  readyListeners.add(listener);
  if (ready) listener(ready);
  return () => { readyListeners.delete(listener); };
}

// Switch to the downloaded build now. The app reloads on the same page.
export const applyUpdate = (id) => CapacitorUpdater.set({ id });

async function json(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error(`${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

// The build the app is running now (written into every app copy).
export async function currentBuild() {
  try {
    return (await json('/app-build.json')).build || null;
  } catch {
    return null;
  }
}

async function check() {
  if (navigator.connection?.saveData) return null; // Data Saver is on
  const [latest, running, info] = await Promise.all([json(LATEST_URL), currentBuild(), App.getInfo()]);
  if (!latest?.build || !latest.url || latest.build === running) return null;
  // An APK newer than the live site keeps its own code (build names sort by time).
  const { bundle: active } = await CapacitorUpdater.current();
  if (active?.id === 'builtin' && running && latest.build < running) return null;
  // Never give an older APK website code that needs native parts it lacks.
  if (Number(info.build) < Number(latest.minNative || 1)) return null;

  const { bundles = [] } = await CapacitorUpdater.list();
  let bundle = bundles.find((b) => b.version === latest.build && ['success', 'pending'].includes(b.status));
  if (!bundle) {
    bundle = await CapacitorUpdater.download({
      url: `${SITE_URL}/${latest.url.replace(/^\/+/, '')}`,
      version: latest.build,
      checksum: latest.checksum,
    });
  }
  await CapacitorUpdater.next({ id: bundle.id }); // used on the next start
  pendingId = bundle.id;
  ready = { id: bundle.id, build: latest.build };
  readyListeners.forEach((listener) => listener(ready));
  return latest.build;
}

export function checkForUpdate({ force = false } = {}) {
  if (checking) return checking;
  if (!force && Date.now() - lastCheck < CHECK_EVERY_MS) return Promise.resolve(null);
  lastCheck = Date.now();
  checking = check()
    .catch((error) => {
      console.warn('Live update check failed:', error?.message || error);
      return null;
    })
    .finally(() => { checking = null; });
  return checking;
}

// Call once when the app has started: confirms this build works, then keeps
// checking for newer ones.
export async function startLiveUpdates() {
  await CapacitorUpdater.notifyAppReady().catch(() => {});
  checkForUpdate({ force: true });
  return App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) {
      hiddenAt = Date.now();
      return;
    }
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    if (pendingId && away >= APPLY_AFTER_HIDDEN_MS) {
      // Back after a while: switch now (stays on the same page).
      CapacitorUpdater.set({ id: pendingId }).catch(() => {});
      return;
    }
    checkForUpdate();
  });
}
