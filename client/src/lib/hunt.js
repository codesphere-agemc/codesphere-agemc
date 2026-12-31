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

/** "2d 3h", "3h 5m" or "12m". */
export function until(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days) return hours ? `${days}d ${hours}h` : `${days}d`;
  return [hours && `${hours}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(' ');
}

/** The clue to work on now: open, not solved, and readable with the pieces they have. */
export const currentClue = (hunt) => hunt.days.find((d) => d.open && !d.solved && !d.needs?.length);

/** Where the member stands, for the home page and the dashboard: { title, text, go }. */
export function huntStep(hunt, now) {
  if (hunt.finishedAt) return { title: 'You restored the lost commit', text: 'Your rewards are on the hunt page.', go: 'See your rewards' };
  const next = hunt.days.find((d) => !d.open);
  const found = hunt.days.filter((d) => d.solved).length;
  const waiting = hunt.days.filter((d) => d.open && !d.solved).length;
  const nextText = next ? `Clue ${next.day} opens in ${until(next.opensAt - now)}.` : '';
  if (now < hunt.startsAt) return { title: `First clue in ${until(hunt.startsAt - now)}`, text: 'Five clues hide on this site, one more every evening at 7. Try the practice clue while you wait.', go: 'See how to play' };
  if (waiting) {
    const clues = waiting === 1 ? '1 clue is open now' : `${waiting} clues are open now`;
    return { title: clues, text: `${hunt.signedIn ? `You have ${found} of 5 pieces.` : 'Find the pages they hide on and solve the puzzles.'} ${nextText}`.trim(), go: 'Play' };
  }
  return { title: `${found} of 5 pieces found`, text: nextText, go: 'See your pieces' };
}

// The riddle a member took along while looking, in this tab only.
const RIDDLE_KEY = 'codesphere_hunt_riddle';
export function carriedRiddle(day) {
  try {
    if (day) sessionStorage.setItem(RIDDLE_KEY, String(day));
    if (day === null) sessionStorage.removeItem(RIDDLE_KEY);
    return Number(sessionStorage.getItem(RIDDLE_KEY)) || 0;
  } catch {
    return 0;
  }
}

/** A practice clue, made here: it gives no piece and no XP, and the server never hears of it. */
export function practiceClue() {
  const pick = (from, to) => from + Math.floor(Math.random() * (to - from + 1));
  const [start, step] = [pick(3, 9), pick(2, 6)];
  return {
    answer: start + 3 * step,
    clue: {
      title: 'The warm-up',
      story: 'You found it. Every clue opens like this: a short story, then a puzzle.',
      body: `What does this program print?\n\`\`\`\nx = ${start}\nfor i in range(3):\n    x = x + ${step}\nprint(x)\n\`\`\``,
      hint: `range(3) runs the line inside three times. Start with ${start} and add ${step} each time.`,
    },
    found: { piece: 'ok', after: 'That is all there is to it. A real piece looks like a3, and five of them make the commit id.' },
  };
}
