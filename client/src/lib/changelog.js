// The 2026 changelog (/2026): the words, and the card members share.
import { fitLines, fontsReady, HEAD, SANS } from './canvasText';
import { SITE_URL } from './seo';

// What a release note says. The first word of each release is what changed:
// something fixed, or something added.
const KINDS = [
  { id: 'bugs', section: 'Fixed', one: 'daily bug fixed', many: 'daily bugs fixed' },
  { id: 'answers', section: 'Fixed', one: 'question answered for someone else', many: 'questions answered for others' },
  { id: 'joined', section: 'Added', one: 'new member', many: 'new members' },
  { id: 'pulls', section: 'Added', one: 'pull request merged', many: 'pull requests merged' },
  { id: 'projects', section: 'Added', one: 'project published', many: 'projects published' },
  { id: 'builds', section: 'Added', one: 'Build Challenge passed', many: 'Build Challenges passed' },
  { id: 'events', section: 'Added', one: 'event attended', many: 'events attended' },
  { id: 'reverse', section: 'Added', one: 'Reverse Coding challenge solved', many: 'Reverse Coding challenges solved' },
  { id: 'aptitude', section: 'Added', one: 'aptitude question solved', many: 'aptitude questions solved' },
  { id: 'tests', section: 'Added', one: 'mock test finished', many: 'mock tests finished' },
  { id: 'dailies', section: 'Added', one: 'daily aptitude challenge finished', many: 'daily aptitude challenges finished' },
  { id: 'challenges', section: 'Added', one: 'coding challenge solved', many: 'coding challenges solved' },
  { id: 'posts', section: 'Added', one: 'forum post written', many: 'forum posts written' },
  { id: 'badges', section: 'Added', one: 'badge earned', many: 'badges earned' },
];
// The club's own words for the same things.
const CLUB_WORDS = { events: ['seat filled at our events', 'seats filled at our events'], answers: ['question answered by another member', 'questions answered by other members'] };

export const number = (n) => n.toLocaleString('en-IN');

/** [{ id, section, n, text }] for a month or the whole year. */
export function notes(counts, isClub = false) {
  return KINDS.filter((k) => counts[k.id] > 0).map((k) => {
    const [one, many] = (isClub && CLUB_WORDS[k.id]) || [k.one, k.many];
    return { id: k.id, section: k.section, n: counts[k.id], text: counts[k.id] === 1 ? one : many };
  });
}

const noon = (day) => new Date(`${day}T12:00:00+05:30`);
const shown = (day, options) => noon(day).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', ...options });
export const dayName = (day) => shown(day, { day: 'numeric', month: 'long' });
export const monthName = (month) => shown(`${month}-15`, { month: 'long' });
export const inIndia = (date) => new Date(date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export function hourName(hour) {
  const at = (h) => `${h % 12 || 12}`;
  const half = (h) => (h % 24 < 12 ? 'AM' : 'PM');
  const end = (hour + 1) % 24;
  return `${at(hour)}${half(hour) === half(end) ? '' : ` ${half(hour)}`} and ${at(end)} ${half(end)}`;
}

// ---------- the card ----------

export const CARD_WIDTH = 1080;
const SIZES = {
  post: { height: 1350, top: 78, cell: 35, lines: 5, line: 62 },
  story: { height: 1920, top: 210, cell: 57, lines: 6, line: 78 }, // clear of a story's own buttons
};
export const cardHeight = (shape) => SIZES[shape].height;
const EDGE = 72;
const WIDTH = CARD_WIDTH - EDGE * 2;
const ORANGE = '#ff6236';
const INK = '#0f1838';
const faint = (alpha) => `rgba(15, 24, 56, ${alpha})`;

// Weeks as columns, Monday at the top, from the site's first week to New Year's Eve.
function calendar(firstDay, lastDay) {
  const days = [];
  const start = noon(firstDay);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  for (let at = start; inIndia(at) <= lastDay; at = new Date(at.getTime() + 86400000)) {
    days.push({ day: inIndia(at), column: Math.floor(days.length / 7), row: days.length % 7 });
  }
  return days;
}

/**
 * Draws a card. `who`: a member's or the club's part of the changelog, with
 * `title` (the name on it) and `since` (their first day). `invite`: ask people
 * to the New Year launch.
 */
export async function drawCard(canvas, { who, isClub, firstDay, lastDay, today, invite }, shape = 'post') {
  await fontsReady(who.title);
  const size = SIZES[shape];
  canvas.width = CARD_WIDTH;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 0, CARD_WIDTH, size.height);
  ctx.fillStyle = INK;
  let y = size.top + 34;

  ctx.font = `800 40px ${HEAD}`;
  ctx.fillText('CodeSphere', EDGE, y);
  ctx.textAlign = 'right';
  ctx.fillText('Changelog', CARD_WIDTH - EDGE, y);
  ctx.textAlign = 'left';

  // "v2026", as wide as the card.
  ctx.font = `800 300px ${HEAD}`;
  const letters = ctx.measureText('v2026');
  const big = (300 * WIDTH) / (letters.actualBoundingBoxRight + letters.actualBoundingBoxLeft);
  ctx.font = `800 ${big}px ${HEAD}`;
  const word = ctx.measureText('v2026');
  y += 52 + word.actualBoundingBoxAscent;
  ctx.fillText('v2026', EDGE + word.actualBoundingBoxLeft, y);

  const name = fitLines(ctx, who.title, WIDTH, { from: 68, to: 40, twoFrom: 44 });
  y += 34 + name.size * 0.86;
  name.lines.forEach((line, i) => ctx.fillText(line, EDGE, y + i * name.size * 1.1));
  // Bengali letters hang lower than Latin ones.
  const hang = ctx.measureText(name.lines.at(-1)).actualBoundingBoxDescent;
  y += (name.lines.length - 1) * name.size * 1.1 + Math.max(46, hang + 32);
  ctx.font = `500 32px ${SANS}`;
  ctx.fillText(who.subtitle, EDGE, y);

  // One square a day, darker the more they did. The busiest day is white.
  const days = calendar(firstDay, lastDay);
  const columns = days.at(-1).column + 1;
  const gap = 8;
  const w = (WIDTH - gap * (columns - 1)) / columns;
  const top = y + 38;
  const most = Math.max(1, ...Object.values(who.days));
  days.forEach(({ day, column, row }) => {
    const count = who.days[day] || 0;
    const counts = day >= firstDay && day >= who.since && day <= today;
    ctx.fillStyle = who.busiest?.day === day ? '#ffffff'
      : count ? faint([0.45, 0.7, 1][Math.min(2, Math.floor((count / most) * 3))])
        : faint(counts ? 0.15 : 0.06);
    ctx.beginPath();
    ctx.roundRect(EDGE + column * (w + gap), top + row * (size.cell + gap), w, size.cell, 6);
    ctx.fill();
  });
  y = top + 7 * size.cell + 6 * gap + 36;
  ctx.fillStyle = INK;
  ctx.font = `700 26px ${SANS}`;
  days.forEach(({ day, column, row }) => {
    if (row === 0 && (column === 0 || Number(day.slice(8)) <= 7)) ctx.fillText(shown(day, { month: 'short' }), EDGE + column * (w + gap), y);
  });

  // The notes, as lines added in a diff.
  const all = notes(who.totals, isClub);
  const list = all.length ? all.slice(0, size.lines) : [{ n: 1, text: 'new member. First release in 2027.' }];
  y += 76;
  const address = size.height - size.top + 12;
  // A two-line name pushes the notes down: they close up, clear of the address.
  const step = Math.min(size.line, (address - (invite ? 108 : 66) - y) / Math.max(1, list.length - 1));
  list.forEach(({ n, text }) => {
    ctx.font = `800 44px ${HEAD}`;
    ctx.fillText('+', EDGE, y);
    const count = number(n);
    ctx.fillText(count, EDGE + 46, y);
    const x = EDGE + 46 + ctx.measureText(count).width + 14;
    ctx.font = `500 38px ${SANS}`;
    ctx.fillText(text, x, y, CARD_WIDTH - EDGE - x);
    y += step;
  });

  ctx.font = `700 30px ${SANS}`;
  if (invite) ctx.fillText('Join the 2027 launch: 31 December, 11:30 PM', EDGE, address - 42);
  ctx.fillText(`${SITE_URL.replace('https://', '')}/2026`, EDGE, address);
}

/** The card as a PNG file. */
export async function cardFile(card, shape) {
  const canvas = document.createElement('canvas');
  await drawCard(canvas, card, shape);
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the picture.'))), 'image/png');
  });
  canvas.width = 0; // gives the memory back at once on phones
  return new File([blob], `codesphere-2026${card.isClub ? '-club' : ''}${shape === 'story' ? '-story' : ''}.png`, { type: 'image/png' });
}
