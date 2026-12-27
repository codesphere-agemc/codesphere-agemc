// App lock: the app opens only with the phone's own fingerprint, face, PIN,
// pattern or password (PhoneSecurity.java). Off until the member turns it on.
// It locks when the app is opened, and when the app comes back after GRACE_MS.
// It is a lock on this phone's screen; the server doesn't know about it.
import { App } from '@capacitor/app';
import { CodeSphereNative } from './native';

const ON_KEY = 'codesphere_app_lock';
// sessionStorage lasts as long as the open app: it survives the reload of a live
// update, but not closing the app.
const UNLOCKED_KEY = 'codesphere_app_unlocked';
const LEFT_KEY = 'codesphere_app_left_at';
const GRACE_MS = 60 * 1000; // choosing a file or copying a code shouldn't lock

const isOn = () => localStorage.getItem(ON_KEY) === '1';
const signedIn = () => Boolean(localStorage.getItem('codesphere_token'));

function mustLock() {
  if (!isOn() || !signedIn()) return false;
  if (sessionStorage.getItem(UNLOCKED_KEY) !== '1') return true;
  const left = Number(sessionStorage.getItem(LEFT_KEY) || 0);
  if (!left) return false;
  const away = Date.now() - left;
  return away < 0 || away > GRACE_MS; // below 0: the phone's clock was changed
}

// on: the setting. locked: waiting for the fingerprint. covered: the app is in
// the background, so its contents are hidden. error: why unlocking didn't work.
let state = { on: isOn(), locked: mustLock(), covered: false, asking: false, error: '', noScreenLock: false };
const listeners = new Set();
let askedAt = 0; // when the phone's prompt last closed

function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export const getLock = () => state;
export function subscribeLock(listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function markUnlocked() {
  sessionStorage.setItem(UNLOCKED_KEY, '1');
  sessionStorage.removeItem(LEFT_KEY);
}

const MESSAGES = {
  cancelled: '',
  unavailable: 'This phone has no screen lock any more. Set one in the phone’s settings, or sign out and use your password.',
};
export const reason = (error) => MESSAGES[error?.code] ?? (error?.message || 'That didn’t work. Please try again.');

export async function unlock() {
  if (!state.locked || state.asking) return;
  set({ asking: true, error: '' });
  try {
    await CodeSphereNative.unlock({ title: 'Unlock CodeSphere' });
    markUnlocked();
    set({ locked: false, covered: false });
  } catch (error) {
    set({ error: reason(error), noScreenLock: error?.code === 'unavailable' });
  } finally {
    askedAt = Date.now();
    set({ asking: false });
  }
}

// Turning it on or off asks for the phone's lock first: it proves that
// unlocking works, and nobody else can turn it off on an unlocked phone.
export async function setLock(on) {
  await CodeSphereNative.unlock({ title: on ? 'Turn on app lock' : 'Turn off app lock' });
  await CodeSphereNative.setAppLock({ on });
  if (on) localStorage.setItem(ON_KEY, '1');
  else localStorage.removeItem(ON_KEY);
  markUnlocked();
  set({ on, locked: false, covered: false });
}

// Signing out on the lock screen because the phone has no screen lock any more:
// turn app lock off too, or it could never be opened or turned off again.
export function dropUnusableLock() {
  if (!state.noScreenLock) return;
  localStorage.removeItem(ON_KEY);
  set({ on: false, noScreenLock: false });
  CodeSphereNative.setAppLock({ on: false }).catch(() => {});
}

// Call when the member signs in or out. Signed out, there is nothing to lock,
// and signing in counts as unlocking.
export function lockForSession(isSignedIn) {
  if (isSignedIn) return;
  markUnlocked();
  set({ locked: false, covered: false, error: '' });
}

// Call once when the app has started.
export function startLock() {
  if (state.locked && !document.hidden) unlock();
  const handle = App.addListener('appStateChange', ({ isActive }) => {
    if (!isOn() || !signedIn()) return;
    if (!isActive) {
      // The phone's PIN screen also counts as leaving; the first time counts.
      if (!sessionStorage.getItem(LEFT_KEY)) sessionStorage.setItem(LEFT_KEY, String(Date.now()));
      set({ covered: true });
      return;
    }
    const locked = state.locked || mustLock();
    if (locked) sessionStorage.removeItem(UNLOCKED_KEY);
    sessionStorage.removeItem(LEFT_KEY);
    set({ locked, covered: false });
    // Not right after they closed the PIN screen, or it would open forever.
    if (locked && Date.now() - askedAt > 1000) unlock();
  });
  return () => { handle.then((h) => h.remove()); };
}
