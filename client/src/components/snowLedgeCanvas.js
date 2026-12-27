// The snow bank on top of a box (SnowLedge.jsx): a few flakes fall just above
// the box, land on its edge and slowly build an uneven drift. People can
// play with it (snowPlay.js).

import { COL, columnAt as columnOf, drawBank, recover, snowFill, topAt as bankTop } from './snowBank';
import { joinPlay } from './snowPlay';

const EDGE = 16; // The box's top edge is this far above the canvas bottom, px.
const START = 0.45; // How much of the drift is already there at first.
const TAU = Math.PI * 2;

// The finished drift: soft uneven humps, with a small heap near the right end.
function targetHeight(x, width) {
  const heap = (at, size, spread) => size * Math.exp(-(((x - width * at) / spread) ** 2));
  return 13 + Math.sin(x / 37) * 2 + Math.sin(x / 71 + 1.3) * 2.6
    + heap(0.12, 4, 34) + heap(0.8, 5, 30) + heap(0.95, 6, 11);
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ still: boolean, manAt: number, onLift: (px: number) => void }} options
 *   still: one finished picture, no movement. manAt: where the snowman stands
 *   (0-1). onLift: told how deep the snow is there as it grows.
 */
export function createSnowLedge(canvas, { still, manAt, onLift }) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let width = 0;
  let height = 0;
  let edge = 0;
  let target = [];
  let snow = [];
  let flakes = [];
  let puffs = [];
  let fill = null;
  let raf = 0;
  let last = 0;
  let lastLift = -1;

  const columnAt = (x) => columnOf(snow, x);
  const bank = () => ({ snow, width, edge, drop: 11 });
  const topAt = (i) => bankTop(bank(), i);

  const newFlake = (y) => ({
    x: Math.random() * width,
    y,
    r: 0.9 + Math.random() * 1.5,
    speed: 16 + Math.random() * 16, // px per second
    sway: Math.random() * TAU,
  });

  const resize = () => {
    const share = snow.length ? snow.reduce((sum, h, i) => sum + h / target[i], 0) / snow.length : START;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    edge = height - EDGE;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    target = Array.from({ length: Math.ceil(width / COL) + 1 }, (_, i) => targetHeight(i * COL, width));
    snow = target.map((h) => h * (still ? 1 : share));
    const count = Math.round(Math.min(26, Math.max(10, width / 20)));
    flakes = Array.from({ length: count }, () => newFlake(Math.random() * edge));
    fill = snowFill(ctx, edge);
  };

  const land = (x, r) => {
    const c = columnAt(x);
    for (let k = -7; k <= 7; k += 1) {
      const i = c + k;
      if (i < 0 || i >= snow.length) continue;
      snow[i] += (1 - Math.abs(k) / 8) * r * 0.5 * Math.max(0, 1 - snow[i] / target[i]);
    }
  };

  const draw = () => {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#FFFFFF';
    for (const f of flakes) {
      ctx.globalAlpha = Math.min(1, f.y / 26) * 0.9; // fade in from nowhere
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawBank(ctx, bank(), fill);

    ctx.fillStyle = '#FFFFFF';
    for (const p of puffs) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  const tellLift = () => {
    const lift = Math.round(snow[columnAt(width * manAt)] * 2) / 2;
    if (lift === lastLift) return;
    lastLift = lift;
    onLift(lift);
  };

  const step = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const f of flakes) {
      f.sway += dt * 1.4;
      f.y += f.speed * dt;
      f.x += Math.sin(f.sway) * 7 * dt;
      if (f.y >= topAt(columnAt(f.x)) || f.x < -4 || f.x > width + 4) {
        if (f.x >= 0 && f.x <= width) land(f.x, f.r);
        Object.assign(f, newFlake(0));
      }
    }
    // Slow steady growth evens out the places few flakes reach.
    recover(snow, target, dt, 0.07, 0.02);
    puffs = puffs.filter((p) => p.life > 0);
    for (const p of puffs) {
      p.vy += 150 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 1.6;
    }
    tellLift();
    draw();
    raf = requestAnimationFrame(step);
  };

  const start = () => {
    if (still || raf || !width) return;
    last = performance.now();
    raf = requestAnimationFrame(step);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  let onScreen = false;
  const update = () => (onScreen && !document.hidden ? start() : stop());

  const sizeWatch = new ResizeObserver(() => {
    if (canvas.clientWidth === width && canvas.clientHeight === height) return;
    resize();
    if (!width) return;
    tellLift();
    draw();
    update();
  });
  sizeWatch.observe(canvas);
  const screenWatch = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    update();
  });
  screenWatch.observe(canvas);
  document.addEventListener('visibilitychange', update);

  const stopPlay = still ? null : joinPlay({
    box: canvas.parentElement.parentElement, // the ledge's own box
    canvas,
    max: 70,
    sink: 7,
    edge: () => edge,
    width: () => width,
    snow: () => snow,
    changed() {}, // it is drawn on every frame anyway
  });

  return {
    // Snow thrown up around the snowman's feet.
    puff() {
      if (still || !width) return;
      const x = width * manAt;
      const y = topAt(columnAt(x));
      for (let i = 0; i < 16; i += 1) {
        puffs.push({
          x: x + (Math.random() - 0.5) * 24,
          y,
          vx: (Math.random() - 0.5) * 90,
          vy: -25 - Math.random() * 55,
          r: 0.8 + Math.random() * 1.6,
          life: 1,
        });
      }
    },
    destroy() {
      stop();
      stopPlay?.();
      sizeWatch.disconnect();
      screenWatch.disconnect();
      document.removeEventListener('visibilitychange', update);
    },
  };
}
