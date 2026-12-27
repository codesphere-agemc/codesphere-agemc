// What the New Year launch (/2027) shows, by seconds left until midnight.
// Everything follows the server's clock, so every screen shows the same line at
// the same moment, and someone who comes late sees the lines so far.

export const DOORS_S = 30 * 60; // the terminal starts
export const CLOSING_S = 60;
export const FINAL_S = 10;
export const SHOW_S = 42; // the opening fireworks
export const REPLAY_S = 14; // a replay starts this long before midnight
const LATE_S = 8; // arriving later than this after midnight skips the opening

export function phaseAt(left) {
  if (left > DOORS_S) return 'waiting';
  if (left > CLOSING_S) return 'boot';
  if (left > FINAL_S) return 'closing';
  if (left > 0) return 'final';
  return 'live';
}

export const missedMidnight = (left) => left < -LATE_S;

const WAITING = [
  { kind: 'cmd', text: 'codesphere release v2027.0 --dry-run' },
  { kind: 'ok', text: 'release found: v2027.0, "New Year"' },
  { kind: 'info', text: 'goes live 1 Jan 2027, 12:00 AM' },
  { kind: 'info', text: 'terminal opens 31 Dec, 11:30 PM' },
];

const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : more}`;

// `at`: seconds before midnight. `need`: a club number the line can't do without.
const LINES = [
  { at: 1800, kind: 'cmd', text: () => 'codesphere release v2027.0 --to everyone' },
  { at: 1796, kind: 'info', text: () => 'release window open. Alipurduar, 31 Dec 2026' },
  { at: 1700, kind: 'ok', text: () => 'release manager: midnight (IST)' },
  { at: 1500, kind: 'ok', need: 'members', text: (s) => `${many(s.members, 'member')} on board` },
  { at: 1300, kind: 'ok', need: 'projects', text: (s) => `${many(s.projects, 'project')} packed` },
  { at: 1100, kind: 'ok', need: 'badges', text: (s) => `${many(s.badges, 'badge')} polished` },
  { at: 900, kind: 'info', text: () => '15 minutes left. Call your friends' },
  { at: 760, kind: 'ok', need: 'threads', text: (s) => `${many(s.threads, 'forum thread')} saved` },
  { at: 640, kind: 'warn', text: () => 'tea supply low, continuing anyway' },
  { at: 480, kind: 'warn', text: () => 'one semicolon missing, as usual' },
  { at: 300, kind: 'info', text: () => '5 minutes left' },
  { at: 180, kind: 'cmd', text: () => 'git tag v2026-final' },
  { at: 174, kind: 'ok', text: () => '2026 tagged. No more changes' },
  { at: 60, kind: 'cmd', text: () => 'codesphere close 2026' },
  { at: 52, kind: 'info', text: () => 'closing 2026...' },
  { at: 38, kind: 'ok', text: () => 'side projects moved to 2027' },
  { at: 26, kind: 'ok', text: () => 'bugs forgiven' },
  { at: 16, kind: 'ok', text: () => '2026 closed. Thank you, everyone' },
];

export function linesAt(left, stats) {
  if (left > DOORS_S) return WAITING.map((line, i) => ({ ...line, id: `w${i}` }));
  return LINES
    .filter((line) => left <= line.at && (!line.need || stats?.[line.need] > 0))
    .map((line) => ({ id: `l${line.at}`, kind: line.kind, text: line.text(stats || {}), fresh: line.at - left < 2.5 }));
}

export function clockParts(left) {
  const s = Math.max(0, Math.ceil(left));
  const two = (n) => String(n).padStart(2, '0');
  return { days: Math.floor(s / 86400), hours: two(Math.floor(s / 3600) % 24), minutes: two(Math.floor(s / 60) % 60), seconds: two(s % 60) };
}

// The opening show, the same on every screen: { t (seconds after midnight), x, y, style, hue, size }.
export function openingShow() {
  let seed = 2027;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const styles = ['peony', 'willow', 'ring', 'peony', 'code'];
  const show = [
    { t: 0, burst: true, x: 0.5, y: 0.36, style: 'peony', hue: 42, size: 1.7 },
    { t: 0.9, text: '2027' },
  ];
  let i = 0;
  for (let t = 4.6; t < SHOW_S - 6; t += 0.75 + random() * 0.9) {
    const pair = random() < 0.35;
    const x = random();
    show.push({ t, x, y: random(), style: styles[i % styles.length], size: 0.8 + random() * 0.5 });
    if (pair) show.push({ t: t + 0.12, x: 1 - x, y: random(), style: styles[i % styles.length], size: 0.8 + random() * 0.4 });
    i += 1;
  }
  for (let n = 0; n < 12; n += 1) show.push({ t: SHOW_S - 5 + n * 0.28, x: (n * 0.37) % 1, y: random(), style: n % 3 === 2 ? 'willow' : 'peony', size: 1 + random() * 0.4 });
  return show.sort((a, b) => a.t - b.t);
}
