// The First Commit 2027 certificate, for the first ten to finish the Lost Commit
// hunt. Drawn on a canvas, so the page, the image and the PDF are the same.
import logo from '../assets/logo.webp';
import { fontsReady, medalImage, metalFor } from './medal';
import { imagePdf } from './pdf';
import { SITE_URL } from './seo';

// A4 landscape. Everything below is in these units; print is drawn at twice
// the size, which is 300 dots per inch.
export const WIDTH = 1754;
export const HEIGHT = 1240;
const PRINT_SCALE = 2;
const BAND = 560; // the night-blue side with the medal
const LEFT = 660;
const TEXT = 1000;

const INK = '#131c3a';
const SOFT = '#4c5776';
const ORANGE = '#f4511e';
const SANS = '"DM Sans", system-ui, sans-serif';
const HEAD = 'Manrope, "Segoe UI", system-ui, sans-serif';
const MONO = 'ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace';

const part = (at, options) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...options }).format(new Date(at));
export const certificateDate = (at) => part(at, { day: 'numeric', month: 'long', year: 'numeric' });
// As git prints it: Tue Jan 5 19:21:07 2027 +0530
const gitDate = (at) => `${part(at, { weekday: 'short' })} ${part(at, { month: 'short' })} ${part(at, { day: 'numeric' })} ${part(at, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })} ${part(at, { year: 'numeric' })} +0530`;

export const certificatePath = (code) => `/certificate/${code}`;
export const nth = (place) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][place - 1] || `number ${place}`;

let logoImage = null;
function loadLogo() {
  logoImage ||= new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => { logoImage = null; resolve(null); };
    image.src = logo;
  });
  return logoImage;
}

function wrap(ctx, text, width) {
  const lines = [''];
  text.split(/\s+/).forEach((word) => {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && ctx.measureText(longer).width > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  });
  return lines;
}

// The largest size at which the name fits, on one line or, if very long, two.
function fitName(ctx, name) {
  for (let size = 104; size >= 40; size -= 4) {
    ctx.font = `800 ${size}px ${HEAD}`;
    const lines = wrap(ctx, name, TEXT);
    const fits = lines.every((line) => ctx.measureText(line).width <= TEXT);
    if (fits && (lines.length === 1 || (size <= 64 && lines.length === 2))) return { size, lines };
  }
  return { size: 40, lines: wrap(ctx, name, TEXT).slice(0, 2) };
}

function ribbon(ctx, fromX, toX, toY) {
  const width = 104;
  const slant = (toX - fromX) / toY;
  ctx.save();
  ctx.transform(1, 0, slant, 1, fromX, 0);
  [[-52, width, ORANGE], [-34, 10, '#ffffff'], [24, 10, '#ffffff']].forEach(([x, w, color]) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, 0, w, toY);
  });
  ctx.restore();
}

function side(ctx, scale, place) {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, '#04071a');
  sky.addColorStop(0.5, '#0a1033');
  sky.addColorStop(1, '#1d2159');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, BAND, HEIGHT);

  const x = BAND / 2;
  const y = 610;
  const size = 430;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, BAND, y - size / 2 + 6);
  ctx.clip();
  ribbon(ctx, x + 150, x, y - size / 2 - 22);
  ctx.fillStyle = 'rgba(4, 7, 26, .34)'; // the front ribbon's shadow on the back one
  ctx.save();
  ctx.transform(1, 0, 150 / (y - size / 2 - 22), 1, x - 150, 0);
  ctx.fillRect(52, 0, 12, y - size / 2 - 22);
  ctx.restore();
  ribbon(ctx, x - 150, x, y - size / 2 - 22);
  ctx.restore();

  const metal = { gold: '#e0a63a', silver: '#b9c2d0', bronze: '#c9814c', steel: '#8296d0' }[metalFor(place)];
  ctx.strokeStyle = metal;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(x, y - size / 2 - 16, 30, 0, 7);
  ctx.stroke();
  ctx.drawImage(medalImage(Math.round(size * scale), place), x - size / 2, y - size / 2, size, size);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 92px ${HEAD}`;
  ctx.fillText(`No. ${place}`, x, 958);
  ctx.fillStyle = '#c3cbe8';
  ctx.font = `500 27px ${SANS}`;
  ctx.fillText('to restore the lost commit', x, 1004);
  ctx.textAlign = 'left';
}

/** Draws a certificate ({ name, place, finishedAt, commit, code, sample }) on a canvas. */
export async function drawCertificate(canvas, cert, scale = 1) {
  const [mark] = await Promise.all([loadLogo(), fontsReady(cert.name)]);
  canvas.width = WIDTH * scale;
  canvas.height = HEIGHT * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  side(ctx, scale, cert.place);

  if (mark) ctx.drawImage(mark, LEFT, 92, 340, (340 * mark.height) / mark.width);

  ctx.fillStyle = SOFT;
  ctx.font = `500 34px ${SANS}`;
  ctx.fillText('This certificate is for', LEFT, 344);

  const { size, lines } = fitName(ctx, cert.name);
  ctx.fillStyle = INK;
  ctx.font = `800 ${size}px ${HEAD}`;
  let y = 368 + size * 0.92;
  lines.forEach((line, i) => ctx.fillText(line, LEFT, y + i * size * 1.1));
  y += (lines.length - 1) * size * 1.1 + 84;

  ctx.font = `500 35px ${SANS}`;
  ctx.fillStyle = INK;
  wrap(ctx, `who solved all five clues of The Lost Commit and was the ${nth(cert.place)} member of CodeSphere to put the first commit of 2027 back together.`, TEXT)
    .forEach((line, i) => ctx.fillText(line, LEFT, y + i * 52));

  // Their own commit, as git would print it.
  const top = 800;
  ctx.fillStyle = '#eef1fa';
  ctx.beginPath();
  ctx.roundRect(LEFT, top, TEXT, 186, 14);
  ctx.fill();
  ctx.font = `700 46px ${MONO}`;
  ctx.fillStyle = SOFT;
  ctx.fillText('commit', LEFT + 36, top + 72);
  const word = ctx.measureText('commit ').width;
  ctx.fillStyle = '#c23a0c';
  ctx.fillText(cert.commit, LEFT + 36 + word, top + 72);
  ctx.font = `500 27px ${MONO}`;
  ctx.fillStyle = INK;
  ctx.fillText(`Date:  ${gitDate(cert.finishedAt)}`, LEFT + 36, top + 138);

  ctx.fillStyle = INK;
  ctx.font = `700 25px ${SANS}`;
  ctx.fillText('CodeSphere, the student coding club', LEFT, 1092);
  ctx.fillStyle = SOFT;
  ctx.font = `500 23px ${SANS}`;
  ctx.fillText('Alipurduar Government Engineering and Management College', LEFT, 1126);
  ctx.fillText(cert.sample ? 'Sample only. A real certificate has its own link here.' : `Check it at ${SITE_URL.replace('https://', '')}${certificatePath(cert.code)}`, LEFT, 1160);

  if (cert.sample) {
    ctx.save();
    ctx.translate(LEFT + TEXT / 2, 610);
    ctx.rotate(-0.24);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244, 81, 30, .16)';
    ctx.font = `800 230px ${HEAD}`;
    ctx.fillText('SAMPLE', 0, 80);
    ctx.restore();
  }
}

/** The certificate as a file, ready to print. */
export async function certificateFile(cert, type) {
  const canvas = document.createElement('canvas');
  await drawCertificate(canvas, cert, PRINT_SCALE);
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the file.'))), type === 'pdf' ? 'image/jpeg' : 'image/png', 0.93);
  });
  const file = type === 'pdf' ? await imagePdf(blob, canvas.width, canvas.height, `First Commit 2027, ${cert.name}`) : blob;
  canvas.width = 0; // gives the memory back at once on phones
  const who = cert.name.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'member';
  return { file, name: `first-commit-2027-${who}.${type === 'pdf' ? 'pdf' : 'png'}` };
}
