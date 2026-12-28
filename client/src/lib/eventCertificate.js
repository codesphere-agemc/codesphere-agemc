// The certificate for an event or a competition, in one of three styles, with
// the colour, wording, logo and signatures an admin chose for that program.
// Drawn on a canvas, so the page, the image and the PDF are the same.
import { canvasFile, fileWord, loadLogo } from './certificate';
import { fontsReady, HEAD, MONO, SANS, wrap } from './canvasText';
import { SITE_URL } from './seo';

const WIDTH = 1754; // A4 landscape, as in certificate.js
const HEIGHT = 1240;
const LEFT = 116;

const INK = '#0b1b2c';
const SOFT = '#4f6175';
const WHITE = '#ffffff';

export const PARTICIPANT = 'Participant';
export const LAYOUTS = [
  { id: 'ticket', label: 'Ticket', hint: 'The date on a coloured stub. Good for workshops and meetups.' },
  { id: 'classic', label: 'Classic', hint: 'Centred inside a frame. Good for formal programs.' },
  { id: 'banner', label: 'Banner', hint: 'The award in large letters at the top. Good for competitions.' },
];
export const PLAIN = { layout: 'ticket', accent: '#f05a36', heading: '', title: '', text: '', logo: '', signatures: [] };
export const HEADING = 'This certificate is for';

const india = (at, options) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...options }).format(new Date(at));
const LONG = { day: 'numeric', month: 'long', year: 'numeric' };

/** "20 January 2027", or "20 to 22 January 2027" for a longer event. */
export function eventDates({ date, endDate }) {
  const from = india(date, LONG);
  const to = endDate ? india(endDate, LONG) : from;
  if (from === to) return from;
  const [day, month, year] = from.split(' ');
  const [, lastMonth, lastYear] = to.split(' ');
  return `${[day, month !== lastMonth || year !== lastYear ? month : '', year !== lastYear ? year : ''].filter(Boolean).join(' ')} to ${to}`;
}

const KINDS = {
  Workshop: 'a workshop', Hackathon: 'a hackathon', 'Community Meetup': 'a community meetup', Interview: 'an interview', 'Coding contest': 'a coding contest', Quiz: 'a quiz', Assessment: 'an assessment', Competition: 'a competition', Program: 'a program',
};
export const eventKind = ({ category, hostName }) => `${KINDS[category] || 'an event'} ${hostName ? `hosted by ${hostName} on CodeSphere` : 'by CodeSphere'}`;

const isAward = ({ award }) => Boolean(award) && award !== PARTICIPANT;
const at = ({ source }) => (source === 'result' ? 'in' : 'at');

/** What someone did, up to the program's title: "attended", "took part in", "earned “Best design” in". */
export function certificateReason(cert) {
  const team = cert.team ? ` with team ${cert.team}` : '';
  if (isAward(cert)) return `earned “${cert.award}”${team} ${at(cert)}`;
  return cert.award === PARTICIPANT ? `took part${team} in` : 'attended';
}

// ---------- colours ----------

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function light(hex) {
  const [r, g, b] = channels(hex).map((c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** Ink or white, whichever reads better on a colour. */
const onColour = (accent) => (contrast(accent, INK) >= contrast(accent, WHITE) ? INK : WHITE);
/** The colour, darkened until it can be read as text on white. */
function asText(accent) {
  let colour = accent;
  while (contrast(colour, WHITE) < 4.5) colour = `#${channels(colour).map((c) => Math.floor(c * 0.92).toString(16).padStart(2, '0')).join('')}`;
  return colour;
}

// ---------- text ----------

// Lays blocks of text under each other: { text, size, min, most, weight, font,
// color, gap }. Everything shrinks together until it fits the height.
function measure(ctx, blocks, width, k) {
  return blocks.map((b) => {
    const font = (size) => `${b.weight} ${size}px ${b.font}`;
    let size = Math.max(b.min, Math.round(b.size * k));
    let lines;
    for (; ; size -= 2) {
      ctx.font = font(size);
      lines = wrap(ctx, b.text, width);
      if ((lines.length <= b.most && lines.every((l) => ctx.measureText(l).width <= width)) || size <= b.min) break;
    }
    if (lines.length > b.most) lines = [...lines.slice(0, b.most - 1), `${lines[b.most - 1]}…`];
    // Some scripts, such as Bengali, have strokes taller than Latin capitals.
    const up = Math.max(size * 0.76, ctx.measureText(lines[0]).actualBoundingBoxAscent);
    const step = size * (b.font === HEAD ? 1.12 : 1.36);
    return { ...b, font: font(size), lines, up, step, gap: b.gap * k, down: b.font === HEAD ? size * 0.14 : 0 };
  });
}

function flow(ctx, blocks, { x, width, top, bottom, align = 'left', middle = false }) {
  const used = blocks.filter((b) => b.text);
  let laid;
  let height;
  for (let k = 1; k > 0.3; k -= 0.04) {
    laid = measure(ctx, used, width, k);
    height = laid.reduce((sum, b) => sum + b.gap + b.up + (b.lines.length - 1) * b.step + b.down, 0);
    if (height <= bottom - top) break;
  }
  let y = middle ? top + Math.max(0, (bottom - top - height) / 2) : top;
  ctx.textAlign = align;
  laid.forEach((b) => {
    ctx.font = b.font;
    ctx.fillStyle = b.color;
    y += b.gap + b.up;
    b.lines.forEach((line, i) => ctx.fillText(line, x, y + i * b.step, width));
    y += (b.lines.length - 1) * b.step + b.down;
  });
  ctx.textAlign = 'left';
}

const small = (text, gap, color = SOFT) => ({ text, size: 35, min: 24, most: 2, weight: 500, font: SANS, color, gap });
const big = (text, size, gap, color = INK, more = {}) => ({ text, size, min: 34, most: 3, weight: 800, font: HEAD, color, gap, ...more });

/** The words of a certificate, the same in every style. */
function words(cert, design) {
  const award = isAward(cert);
  const team = cert.team ? `with team ${cert.team}` : '';
  return {
    heading: design.heading || HEADING,
    award: award ? cert.award : '',
    team,
    reason: award ? [team && `${team},`, at(cert)].filter(Boolean).join(' ') : `who ${certificateReason(cert)}`,
    kind: award ? cert.award : cert.award === PARTICIPANT ? 'Certificate of participation' : 'Certificate of attendance',
    title: design.title || cert.title,
    closing: design.text || `${eventKind(cert)}, on ${eventDates(cert)}.`,
    dates: design.text ? eventDates(cert) : '',
  };
}

// ---------- pictures ----------

const pictures = new Map();
function loadPicture(src) {
  if (!src) return null;
  if (!pictures.has(src)) {
    pictures.set(src, new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = src;
    }));
  }
  return pictures.get(src);
}

// Draws a picture as large as it fits in a box; `side` is where it leans.
function place(ctx, image, x, y, width, height, side = 'left') {
  if (!image) return 0;
  const k = Math.min(width / image.width, height / image.height);
  const [w, h] = [image.width * k, image.height * k];
  ctx.drawImage(image, x + { left: 0, center: (width - w) / 2, right: width - w }[side], y + (height - h) / 2, w, h);
  return w;
}

// One line of text, smaller when it is too long.
function fitted(ctx, text, weight, size, x, y, width) {
  for (let s = size; s >= 15; s -= 1) {
    ctx.font = `${weight} ${s}px ${SANS}`;
    if (ctx.measureText(text).width <= width) break;
  }
  ctx.fillText(text, x, y, width);
}

// Up to three signatures: the picture, a line, the name and the role.
function signatures(ctx, design, images, { x, width, line, align = 'left' }) {
  const list = design.signatures;
  const gap = 44;
  const each = Math.min(320, (width - gap * (list.length - 1)) / list.length);
  const from = align === 'center' ? x + (width - each * list.length - gap * (list.length - 1)) / 2 : x;
  list.forEach((s, i) => {
    const left = from + i * (each + gap);
    place(ctx, images[i], left, line - 100, each, 94, align);
    ctx.fillStyle = SOFT;
    ctx.fillRect(left, line, each, 2);
    ctx.textAlign = align;
    const middle = align === 'center' ? left + each / 2 : left;
    ctx.fillStyle = INK;
    fitted(ctx, s.name, 700, 25, middle, line + 34, each);
    ctx.fillStyle = SOFT;
    fitted(ctx, s.role || '', 500, 22, middle, line + 63, each);
  });
  ctx.textAlign = 'left';
}

function footer(ctx, cert, x, y, align = 'left') {
  ctx.textAlign = align;
  ctx.fillStyle = INK;
  ctx.font = `700 25px ${SANS}`;
  ctx.fillText('CodeSphere, the student coding club', x, y);
  ctx.fillStyle = SOFT;
  ctx.font = `500 23px ${SANS}`;
  ctx.fillText('Alipurduar Government Engineering and Management College', x, y + 34);
  ctx.fillText(cert.sample ? 'Preview. A real certificate has its own link here.' : `Check it at ${SITE_URL.replace('https://', '')}/certificate/${cert.code}`, x, y + 68);
  ctx.textAlign = 'left';
}

// ---------- the three styles ----------

function ticket(ctx, cert, design, { mark, logo, signed }) {
  const text = words(cert, design);
  const width = 1010;
  const edge = 1270; // where the ticket tears
  const middle = (edge + WIDTH) / 2;
  ctx.fillStyle = design.accent;
  ctx.fillRect(edge, 0, WIDTH - edge, HEIGHT);
  // Where it tears: a notch at each end and a row of holes between them.
  ctx.fillStyle = WHITE;
  [0, HEIGHT].forEach((y) => { ctx.beginPath(); ctx.arc(edge, y, 46, 0, 7); ctx.fill(); });
  for (let y = 84; y < HEIGHT - 70; y += 36) { ctx.beginPath(); ctx.arc(edge, y, 8, 0, 7); ctx.fill(); }
  ctx.fillStyle = onColour(design.accent);
  ctx.textAlign = 'center';
  [[india(cert.date, { day: 'numeric' }), `800 290px ${HEAD}`, 640], [india(cert.date, { month: 'long' }), `800 58px ${HEAD}`, 734], [india(cert.date, { year: 'numeric' }), `700 46px ${SANS}`, 796], [cert.category || 'Event', `700 34px ${SANS}`, 132], [cert.sample ? '' : cert.code, `700 30px ${MONO}`, 1160]]
    .forEach(([line, font, y]) => { ctx.font = font; ctx.fillText(line, middle, y); });
  ctx.textAlign = 'left';

  place(ctx, mark, LEFT, 84, 340, 110);
  place(ctx, logo, LEFT + 560, 84, 450, 110, 'right');
  flow(ctx, [
    small(text.heading, 0), big(cert.name, 108, 34),
    big(text.award, 64, 40, asText(design.accent), { most: 2 }), small(text.reason, 40), big(text.title, 64, 30), small(text.closing, 34, INK), small(text.dates, 20),
  ], { x: LEFT, width, top: 300, bottom: signed.length ? 870 : 1020 });
  if (signed.length) signatures(ctx, design, signed, { x: LEFT, width, line: 990 });
  footer(ctx, cert, LEFT, 1112);
}

function classic(ctx, cert, design, { mark, logo, signed }) {
  const text = words(cert, design);
  const middle = WIDTH / 2;
  ctx.strokeStyle = design.accent;
  ctx.lineWidth = 16;
  ctx.strokeRect(44, 44, WIDTH - 88, HEIGHT - 88);
  ctx.lineWidth = 2;
  ctx.strokeRect(68, 68, WIDTH - 136, HEIGHT - 136);
  if (logo) {
    place(ctx, mark, middle - 400, 116, 360, 110, 'right');
    place(ctx, logo, middle + 40, 116, 360, 110, 'left');
  } else place(ctx, mark, middle - 190, 116, 380, 110, 'center');
  flow(ctx, [
    small(text.heading, 0), big(cert.name, 112, 36),
    big(text.award, 66, 42, asText(design.accent), { most: 2 }), small(text.reason, 40), big(text.title, 64, 32), small(text.closing, 36, INK), small(text.dates, 20),
  ], { x: middle, width: 1330, top: 280, bottom: signed.length ? 850 : 1000, align: 'center', middle: true });
  if (signed.length) signatures(ctx, design, signed, { x: 212, width: 1330, line: 966, align: 'center' });
  footer(ctx, cert, middle, 1080, 'center');
}

function banner(ctx, cert, design, { mark, logo, signed }) {
  const text = words(cert, design);
  const width = WIDTH - LEFT * 2;
  const on = onColour(design.accent);
  const edge = 470;
  ctx.fillStyle = design.accent;
  ctx.fillRect(0, 0, WIDTH, edge);
  flow(ctx, [big(text.kind, 128, 0, on, { most: 2 }), big(text.title, 58, 44, on, { most: 2 })], { x: LEFT, width, top: 70, bottom: edge - 80, middle: true });
  flow(ctx, [
    small(text.heading, 0), big(cert.name, 108, 34), small(text.team, 36, INK),
    small(`${text.closing[0].toUpperCase()}${text.closing.slice(1)}`, text.team ? 22 : 36, INK), small(text.dates, 20),
  ], { x: LEFT, width, top: edge + 66, bottom: signed.length ? 870 : 1010 });
  if (signed.length) signatures(ctx, design, signed, { x: LEFT, width, line: 990 });
  footer(ctx, cert, LEFT, 1112);
  const right = WIDTH - LEFT;
  const used = place(ctx, mark, right - 320, 1084, 320, 100, 'right');
  place(ctx, logo, right - used - 44 - 330, 1084, 330, 100, 'right');
}

const DRAW = { ticket, classic, banner };
const turns = new WeakMap(); // the newest drawing of a canvas wins

/** Draws { code, name, award, team, title, category, date, endDate, hostName, design } on a canvas. */
export async function drawEventCertificate(canvas, cert, scale = 1) {
  const turn = (turns.get(canvas) || 0) + 1;
  turns.set(canvas, turn);
  const design = { ...PLAIN, ...cert.design };
  const [mark, logo, signed] = await Promise.all([
    loadLogo(), loadPicture(design.logo), Promise.all(design.signatures.map((s) => loadPicture(s.image))), fontsReady(`${cert.name}${cert.title}${design.title}${design.text}`),
  ]);
  if (turns.get(canvas) !== turn) return;
  canvas.width = WIDTH * scale;
  canvas.height = HEIGHT * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  (DRAW[design.layout] || ticket)(ctx, cert, design, { mark, logo, signed });
}

export const eventCertificateFile = (cert, type) => canvasFile((canvas, scale) => drawEventCertificate(canvas, cert, scale), {
  type,
  title: `${cert.title}, ${cert.name}`,
  name: `${fileWord(cert.title).slice(0, 60)}-${fileWord(cert.name)}`,
});
