// The card a member shares on their birthday: name and photo, never an age.
import { CAKE, CANDLES, candle, flame } from './cake';
import { photoUrlOf } from './avatar';
import { fitLines, fontsReady, HEAD, SANS } from './canvasText';
import { SITE_URL } from './seo';

export const CARD = { width: 1080, height: 1350 };
const COLORS = ['#F05A36', '#F2B33D', '#2BB39A', '#3C8FD0', '#8A6BE0', '#FF8FA3'];
const NAVY = '#10243A';
const MIDDLE = CARD.width / 2;

const toImage = (src, anonymous) => new Promise((resolve) => {
  const image = new Image();
  if (anonymous) image.crossOrigin = 'anonymous'; // otherwise the finished card can't be saved
  image.onload = () => resolve(image);
  image.onerror = () => resolve(null);
  image.src = src;
});
async function photoOf(user) {
  const url = photoUrlOf(user);
  if (!url) return null;
  return Promise.race([toImage(url, true), new Promise((resolve) => { setTimeout(() => resolve(null), 6000); })]);
}

const fill = (ctx, shapes) => shapes.forEach(([d, color]) => { ctx.fillStyle = color; ctx.fill(new Path2D(d)); });

function bunting(ctx, y, across, drop, flag) {
  ctx.strokeStyle = '#7F98B0';
  ctx.lineWidth = 3;
  const wide = CARD.width / across;
  let n = 0;
  for (let s = 0; s < across; s += 1) {
    ctx.beginPath();
    ctx.moveTo(s * wide, y);
    ctx.quadraticCurveTo((s + 0.5) * wide, y + drop * 2, (s + 1) * wide, y);
    ctx.stroke();
    for (let i = 0; i < 6; i += 1, n += 1) {
      const t = (i + 0.5) / 6;
      const x = (s + t) * wide;
      const top = y + 4 * drop * t * (1 - t);
      ctx.fillStyle = COLORS[n % COLORS.length];
      ctx.beginPath();
      ctx.moveTo(x - flag / 2, top);
      ctx.lineTo(x + flag / 2, top);
      ctx.lineTo(x, top + flag * 0.95);
      ctx.fill();
    }
  }
}

function balloon(ctx, x, y, size, color, lean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  ctx.scale(size / 60, size / 60);
  ctx.strokeStyle = '#7F98B0';
  ctx.lineWidth = 1.4;
  ctx.stroke(new Path2D('M30 74c-8 14 9 24 0 38s3 12 0 30'));
  fill(ctx, [['M25 76l5-7 5 7z', color], ['M30 2c16 0 27 12 27 30 0 20-15 38-27 38S3 52 3 32C3 14 14 2 30 2z', color]]);
  ctx.strokeStyle = 'rgba(255,255,255,.5)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D('M15 32c0-10 5-17 12-20'));
  ctx.restore();
}

export async function drawBirthdayCard(canvas, user) {
  const name = (user.name || 'Member').trim();
  const [photo] = await Promise.all([photoOf(user), fontsReady(name)]);
  canvas.width = CARD.width;
  canvas.height = CARD.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, CARD.width, CARD.height);

  // Confetti, always in the same places, clear of the words.
  for (let i = 0; i < 90; i += 1) {
    const scatter = (n) => Math.abs(Math.sin(n) * 43758.5453) % 1;
    const x = scatter(i * 12.9898 + 1) * CARD.width;
    const y = 190 + scatter(i * 78.233 + 2) * 1000;
    if (x > 210 && x < CARD.width - 210) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(i);
    ctx.fillStyle = COLORS[i % COLORS.length];
    ctx.globalAlpha = 0.75;
    ctx.fillRect(-9, -5, 18, 10);
    ctx.restore();
  }
  bunting(ctx, -6, 2, 60, 62);
  balloon(ctx, 44, 250, 128, COLORS[0], -0.08);
  balloon(ctx, 138, 420, 96, COLORS[1], 0.06);
  balloon(ctx, 910, 240, 132, COLORS[3], 0.08);
  balloon(ctx, 846, 430, 92, COLORS[5], -0.06);

  // The photo, or initials.
  const [cy, r] = [340, 150];
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(MIDDLE, cy, r + 12, 0, 7);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(MIDDLE, cy, r, 0, 7);
  ctx.clip();
  ctx.fillStyle = COLORS[0];
  ctx.fillRect(MIDDLE - r, cy - r, r * 2, r * 2);
  ctx.textAlign = 'center';
  if (photo) {
    const k = Math.max((r * 2) / photo.width, (r * 2) / photo.height);
    ctx.drawImage(photo, MIDDLE - (photo.width * k) / 2, cy - (photo.height * k) / 2, photo.width * k, photo.height * k);
  } else {
    ctx.fillStyle = '#fff';
    ctx.font = `800 128px ${HEAD}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(name.split(/\s+/).slice(0, 2).map((part) => [...part][0]).join('').toUpperCase(), MIDDLE, cy + 8);
  }
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFD27A';
  ctx.font = `800 60px ${HEAD}`;
  ctx.fillText('Happy birthday', MIDDLE, 604);
  ctx.fillStyle = '#fff';
  const { size, lines } = fitLines(ctx, name, 860, { from: 112, to: 52, twoFrom: 80 });
  const top = 604 + 34 + size * 0.86;
  lines.forEach((line, i) => ctx.fillText(line, MIDDLE, top + i * size * 1.12, 900));

  // The cake stands on the footer line whatever the name's length.
  ctx.save();
  ctx.translate(MIDDLE - 228, 868);
  ctx.scale(1.9, 1.9);
  fill(ctx, CAKE);
  CANDLES.forEach((c) => fill(ctx, [...candle(c.x, c.color), ...flame(c.x)]));
  ctx.restore();

  ctx.fillStyle = '#fff';
  ctx.font = `800 36px ${HEAD}`;
  ctx.fillText('Celebrating with CodeSphere', MIDDLE, 1274);
  ctx.fillStyle = '#A9BFD3';
  ctx.font = `500 28px ${SANS}`;
  ctx.fillText(SITE_URL.replace('https://', ''), MIDDLE, 1314);
}

export async function birthdayCardFile(canvas) {
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the picture.'))), 'image/png');
  });
  return new File([blob], 'codesphere-birthday.png', { type: 'image/png' });
}
