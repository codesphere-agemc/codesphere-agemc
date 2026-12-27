// The Lost Commit treasure hunt (/hunt). Clues, answers and the pages they hide
// on stay on the server (server/utils/hunt.js); the browser only asks.
import { apiRequest } from './api';

const FRESH_MS = 60 * 1000;
const PREVIEW_KEY = 'codesphere_hunt_preview'; // an admin trying it early, in this tab only
const CHANGED = 'codesphere:hunt';

let last = null; // { at, token, promise }

export function huntPreview(on) {
  try {
    if (on === true) sessionStorage.setItem(PREVIEW_KEY, '1');
    if (on === false) sessionStorage.removeItem(PREVIEW_KEY);
    if (on !== undefined) last = null;
    return sessionStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
}

/** The hunt as this member sees it. `offset`: server time minus this device's. */
export function getHunt(token, { fresh = false } = {}) {
  if (!fresh && last && last.token === token && Date.now() - last.at < FRESH_MS) return last.promise;
  const promise = apiRequest(`/hunt${huntPreview() ? '?preview=1' : ''}`).then((r) => ({ ...r, offset: r.now - Date.now() }));
  promise.catch(() => { last = null; });
  last = { at: Date.now(), token, promise };
  return promise;
}

const post = (url, body) => apiRequest(url, { method: 'POST', body: JSON.stringify({ ...body, ...(huntPreview() ? { preview: 1 } : {}) }) });

export const lookHere = (path) => apiRequest(`/hunt/here?path=${encodeURIComponent(path)}${huntPreview() ? '&preview=1' : ''}`).then((r) => r.day);
export const openClue = (day, path) => post('/hunt/open', { day, path }).then((r) => r.clue);
export async function sendAnswer(day, answer) {
  const result = await post('/hunt/answer', { day, answer });
  if (result.right) {
    last = null;
    window.dispatchEvent(new CustomEvent(CHANGED));
  }
  return result;
}
export function onHuntChange(handler) {
  window.addEventListener(CHANGED, handler);
  return () => window.removeEventListener(CHANGED, handler);
}

const SHOWN = { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' };
export const huntTime = (at) => new Date(at).toLocaleString('en-IN', SHOWN);
