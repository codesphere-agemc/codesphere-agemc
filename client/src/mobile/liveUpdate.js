// Live updates: new website builds reach the app without a new APK.
// Every website deploy publishes /app-bundle/latest.json and a zip of the app
// copy (scripts/build-app.mjs). The app downloads a newer zip in the
// background, checks its SHA-256 and switches to it without a tap:
//   - at once, if the app has just opened and nobody has touched it yet;
//   - otherwise when the member leaves the app (the plugin does this).
// Until then "Update ready" (AppUpdateCard) offers to switch now. On pages where
// a reload could lose work (BUSY_PAGE, or once something is typed or a file is
// being chosen) nothing switches until the member goes to another page.
// If a new build doesn't report itself working within 10 s (notifyAppReady),
// the updater plugin goes back to the last good build by itself.
import { App } from '@capacitor/app';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { SITE_URL } from '../lib/platform';
import { getLock } from './appLock';

const LATEST_URL = `${SITE_URL}/app-bundle/latest.json`;
const CHECK_EVERY_MS = 10 * 60 * 1000; // at most every 10 minutes
const HOLD_MS = 24 * 60 * 60 * 1000; // a forgotten hold ends by itself
const AUTO_KEY = 'codesphere_app_auto_update'; // last build switched to on opening

// Pages where a reload could lose work: tests, code and forms. And the New Year
// launch, so midnight isn't interrupted.
const BUSY_PAGE = /^\/(2027|hunt|aptitude\/(exam|practice|daily)|playground|reverse-coding\/|projects\/(challenges|guided)\/|admin|host\/|login|register|reset-password|contact)|\/(new|edit)$/;
export const isBusyPage = (pathname) => BUSY_PAGE.test(pathname);

let checking = null;
let lastCheck = 0;
let held = null; // is the plugin told to wait? (null: not told yet)
let touched = false; // has the member used the app since it opened?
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

// The plugin switches builds whenever the app goes to the background, so it is
// told to wait while a reload could lose work.
function hold(busy) {
  if (busy === held) return;
  held = busy;
  const told = busy
    ? CapacitorUpdater.setMultiDelay({
      delayConditions: [{ kind: 'date', value: new Date(Date.now() + HOLD_MS).toISOString() }],
    })
    : CapacitorUpdater.cancelDelay();
  told.catch(() => { held = null; });
}

// Call on every page change. Leaving a page also ends a hold for typing or a file.
export const holdUpdates = (pathname) => hold(isBusyPage(pathname));

// Just opened and not touched yet: switch now. Once per build, so a build that
// fails to start (and is rolled back) can't restart the app again and again.
async function applyIfUntouched({ id, build }) {
  if (getLock().asking) return; // a reload would lose the answer to the unlock prompt
  if (touched || document.hidden || isBusyPage(window.location.pathname)) return;
  if (localStorage.getItem(AUTO_KEY) === build) return;
  localStorage.setItem(AUTO_KEY, build);
  await applyUpdate(id);
}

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
  ready = { id: bundle.id, build: latest.build };
  await applyIfUntouched(ready).catch(() => {}); // on failure: the card, or the next start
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
  const onTouch = () => { touched = true; };
  ['pointerdown', 'keydown'].forEach((type) => window.addEventListener(type, onTouch, { capture: true, once: true }));
  // Typing in any box, or choosing a file (Android's file picker puts the app in
  // the background), waits too, until the member leaves that page.
  window.addEventListener('input', () => hold(true), true);
  window.addEventListener('click', ({ target }) => { if (target?.matches?.('input[type="file"]')) hold(true); }, true);
  await CapacitorUpdater.notifyAppReady().catch(() => {});
  checkForUpdate({ force: true });
  // While the app stays open, and each time it comes back.
  const timer = setInterval(() => { if (!document.hidden) checkForUpdate(); }, CHECK_EVERY_MS);
  const handle = await App.addListener('appStateChange', ({ isActive }) => { if (isActive) checkForUpdate(); });
  return { remove: () => { clearInterval(timer); handle.remove(); } };
}
