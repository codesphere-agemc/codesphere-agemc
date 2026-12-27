// The certificate for attending an event: a ticket whose stub carries the date.
// Drawn on a canvas, so the page, the image and the PDF are the same.
import { canvasFile, fileWord, loadLogo } from './certificate';
import { fontsReady, HEAD, MONO, SANS, wrap } from './canvasText';
import { SITE_URL } from './seo';

const WIDTH = 1754; // A4 landscape, as in certificate.js
const HEIGHT = 1240;
const LEFT = 116;
const TEXT = 1010;
const STUB = 1270; // where the ticket tears

const INK = '#0b1b2c';
const SOFT = '#4f6175';
const ORANGE = '#f05a36';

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

const KINDS = { Workshop: 'a workshop', Hackathon: 'a hackathon', 'Community Meetup': 'a community meetup' };
export const eventKind = ({ category, hostName }) => `${KINDS[category] || 'an event'} ${hostName ? `hosted by ${hostName} on CodeSphere` : 'by CodeSphere'}`;

// The largest size at which text fits in a few lines.
function fit(ctx, text, { from, to, lines: most }) {
  for (let size = from; ; size -= 4) {
    ctx.font = `800 ${size}px ${HEAD}`;
    const lines = wrap(ctx, text, TEXT);
    const fits = lines.length <= (size > from * 0.62 ? Math.min(2, most) : most) && lines.every((line) => ctx.measureText(line).width <= TEXT);
    if (fits || size <= to) return { size, lines: lines.slice(0, most) };
  }
}

function heading(ctx, text, y, options) {
  const { size, lines } = fit(ctx, text, options);
  ctx.fillStyle = INK;
  // Some scripts, such as Bengali, have strokes taller than Latin capitals.
  const top = y + Math.max(size * 0.95, ctx.measureText(lines[0]).actualBoundingBoxAscent + 14);
  lines.forEach((line, i) => ctx.fillText(line, LEFT, top + i * size * 1.12));
  return top + (lines.length - 1) * size * 1.12;
}

function stub(ctx, cert) {
  const middle = (STUB + WIDTH) / 2;
  ctx.fillStyle = ORANGE;
  ctx.fillRect(STUB, 0, WIDTH - STUB, HEIGHT);
  // Where it tears: a notch at each end and a row of holes between them.
  ctx.fillStyle = '#ffffff';
  [0, HEIGHT].forEach((y) => { ctx.beginPath(); ctx.arc(STUB, y, 46, 0, 7); ctx.fill(); });
  for (let y = 84; y < HEIGHT - 70; y += 36) { ctx.beginPath(); ctx.arc(STUB, y, 8, 0, 7); ctx.fill(); }

  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.font = `800 290px ${HEAD}`;
  ctx.fillText(india(cert.date, { day: 'numeric' }), middle, 640);
  ctx.font = `800 58px ${HEAD}`;
  ctx.fillText(india(cert.date, { month: 'long' }), middle, 734);
  ctx.font = `700 46px ${SANS}`;
  ctx.fillText(india(cert.date, { year: 'numeric' }), middle, 796);
  ctx.font = `700 34px ${SANS}`;
  ctx.fillText(cert.category || 'Event', middle, 132);
  ctx.font = `700 30px ${MONO}`;
  ctx.fillText(cert.code, middle, 1160);
  ctx.textAlign = 'left';
}

/** Draws { code, name, title, category, date, endDate, hostName } on a canvas. */
export async function drawEventCertificate(canvas, cert, scale = 1) {
  const [mark] = await Promise.all([loadLogo(), fontsReady(`${cert.name}${cert.title}`)]);
  canvas.width = WIDTH * scale;
  canvas.height = HEIGHT * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  stub(ctx, cert);

  if (mark) ctx.drawImage(mark, LEFT, 92, 340, (340 * mark.height) / mark.width);
  const small = (text, y) => { ctx.fillStyle = SOFT; ctx.font = `500 35px ${SANS}`; ctx.fillText(text, LEFT, y); };

  small('This certificate is for', 372);
  let y = heading(ctx, cert.name, 396, { from: 108, to: 40, lines: 3 });
  small('who attended', y + 96);
  y = heading(ctx, cert.title, y + 116, { from: 64, to: 34, lines: 3 });
  ctx.fillStyle = INK;
  ctx.font = `500 35px ${SANS}`;
  wrap(ctx, `${eventKind(cert)}, on ${eventDates(cert)}.`, TEXT).slice(0, 3).forEach((line, i) => ctx.fillText(line, LEFT, y + 74 + i * 48));

  ctx.fillStyle = INK;
  ctx.font = `700 25px ${SANS}`;
  ctx.fillText('CodeSphere, the student coding club', LEFT, 1092);
  ctx.fillStyle = SOFT;
  ctx.font = `500 23px ${SANS}`;
  ctx.fillText('Alipurduar Government Engineering and Management College', LEFT, 1126);
  ctx.fillText(`Check it at ${SITE_URL.replace('https://', '')}/certificate/${cert.code}`, LEFT, 1160);
}

export const eventCertificateFile = (cert, type) => canvasFile((canvas, scale) => drawEventCertificate(canvas, cert, scale), {
  type,
  title: `${cert.title}, ${cert.name}`,
  name: `${fileWord(cert.title).slice(0, 60)}-${fileWord(cert.name)}`,
});
