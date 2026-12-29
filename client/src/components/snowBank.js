// Shared by the snow on top of boxes (snowLedgeCanvas.js, SnowCaps.jsx):
// drawing a bank of snow, moving it, and snow in the air. Playing with it
// (snowballs, snowmen) is in snowPlay.js.
// A bank is an array of snow depths in px, one for every COL px of its width.

export const COL = 3;
const TAU = Math.PI * 2;

export const columnAt = (snow, x) => Math.max(0, Math.min(snow.length - 1, Math.round(x / COL)));

/* ---------- Drawing ---------- */

// 0 at the two ends, 1 in the middle: the bank rounds off over the corners.
const roundOff = (x, width) => {
  const t = Math.min(1, Math.min(x, width - x) / 20);
  return Math.sqrt(Math.max(0, t * (2 - t)));
};

/** Top of the snow at column i. drop: how far the ends hang over the corners. */
export function topAt({ snow, width, edge, drop }, i) {
  if (!drop) return edge - snow[i];
  const k = roundOff(Math.min(width, i * COL), width);
  return edge - snow[i] * k + (1 - k) * drop;
}

export function snowFill(ctx, edge) {
  const fill = ctx.createLinearGradient(0, edge - 20, 0, edge + 12);
  fill.addColorStop(0, '#FFFFFF');
  fill.addColorStop(0.55, '#F1F8FE');
  fill.addColorStop(1, '#C9E0F2');
  return fill;
}

export function drawBank(ctx, bank, fill) {
  const { snow, width, edge, drop } = bank;
  // Swept bare, the underside thins out too.
  const bottomAt = (x) => {
    const thin = Math.min(1, snow[columnAt(snow, x)] / 5);
    const wavy = 3 + Math.sin(x / 19) * 1.3 + Math.sin(x / 43) * 1.5;
    return edge + wavy * thin + (drop ? (1 - roundOff(x, width)) * (drop - 2) : 0);
  };
  ctx.beginPath();
  ctx.moveTo(0, topAt(bank, 0));
  for (let i = 1; i < snow.length; i += 1) ctx.lineTo(Math.min(width, i * COL), topAt(bank, i));
  for (let x = width; x >= 0; x -= COL) ctx.lineTo(x, bottomAt(x));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  // A blue shade underneath, so the snow also shows on a white box.
  ctx.beginPath();
  for (let x = 2; x <= width - 2; x += COL) ctx.lineTo(x, bottomAt(x));
  ctx.strokeStyle = 'rgba(84, 130, 172, .5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // And a fainter one along the top, for pale pages.
  ctx.beginPath();
  for (let i = 0; i < snow.length; i += 1) ctx.lineTo(Math.min(width, i * COL), topAt(bank, i));
  ctx.strokeStyle = 'rgba(104, 152, 194, .55)';
  ctx.stroke();
}

/* ---------- Moving the snow ---------- */

/** Takes snow between two points and returns how much it was (px²). */
export function takeSnow(snow, from, to, share) {
  const first = Math.max(0, Math.round(Math.min(from, to) / COL));
  const last = Math.min(snow.length - 1, Math.round(Math.max(from, to) / COL));
  let area = 0;
  for (let i = first; i <= last; i += 1) {
    const take = snow[i] * share;
    snow[i] -= take;
    area += take * COL;
  }
  return area;
}

/** Adds a heap of this much snow (px²) around x, no higher than max. */
export function addHeap(snow, x, area, max, steep = 0.75) {
  let spread = Math.sqrt(area / (steep * 1.77));
  let high = steep * spread;
  if (high > max) {
    high = max;
    spread = area / (high * 1.77);
  }
  for (let i = 0; i < snow.length; i += 1) {
    const d = (i * COL - x) / spread;
    if (Math.abs(d) < 3) snow[i] = Math.min(max, snow[i] + high * Math.exp(-d * d));
  }
}

/** Steep sides slide; bare patches slowly fill and heaps settle more slowly. */
export function recover(snow, target, dt, fill, settle = fill) {
  let off = 0;
  for (let i = 1; i < snow.length; i += 1) {
    const slope = snow[i] - snow[i - 1];
    if (Math.abs(slope) > COL) {
      const slide = (slope - Math.sign(slope) * COL) * 0.25;
      snow[i] -= slide;
      snow[i - 1] += slide;
    }
  }
  for (let i = 0; i < snow.length; i += 1) {
    const gap = target[i] - snow[i];
    snow[i] += gap * Math.min(1, dt * (gap > 0 ? fill : settle));
    off = Math.max(off, Math.abs(gap));
  }
  return off;
}

/* ---------- Snow in the air: one canvas over the page, only while needed ---------- */
let bits = [];
let air = null;

function airStep(now) {
  const { canvas, ctx } = air;
  const dt = Math.min(0.05, (now - air.last) / 1000);
  air.last = now;
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  bits = bits.filter((b) => b.life > 0);
  if (!bits.length) {
    canvas.remove();
    air = null;
    return;
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = 'rgba(96, 146, 190, .7)'; // so it shows on light pages
  ctx.lineWidth = 0.6;
  for (const b of bits) {
    b.vy += 260 * dt;
    b.vx *= 1 - dt * 1.2;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt * 1.25;
    ctx.globalAlpha = Math.max(0, Math.min(1, b.life * 1.6));
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  requestAnimationFrame(airStep);
}

/** Throws bits of snow up from a point on the screen. */
export function throwSnow(x, y, push, amount) {
  const count = Math.min(Math.round(amount), 160 - bits.length);
  for (let i = 0; i < count; i += 1) {
    bits.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y - Math.random() * 5,
      vx: push * (0.4 + Math.random() * 0.6) + (Math.random() - 0.5) * 70,
      vy: -40 - Math.random() * 85,
      r: 0.8 + Math.random() * 1.7,
      life: 0.7 + Math.random() * 0.4,
    });
  }
  if (air || !bits.length) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'snow-air';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.append(canvas);
  air = { canvas, ctx: canvas.getContext('2d'), last: performance.now() };
  requestAnimationFrame(airStep);
}
