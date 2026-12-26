// The snow bank on top of a box (SnowLedge.jsx): a few flakes fall just above
// the box, land on its edge and slowly build an uneven drift.

const COL = 3; // Width of one column of snow, px.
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

  const columnAt = (x) => Math.max(0, Math.min(snow.length - 1, Math.round(x / COL)));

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
    fill = ctx.createLinearGradient(0, edge - 20, 0, edge + 12);
    fill.addColorStop(0, '#FFFFFF');
    fill.addColorStop(0.55, '#F1F8FE');
    fill.addColorStop(1, '#C9E0F2');
  };

  // 0 at the two ends, 1 in the middle: the bank rounds off over the corners.
  const roundOff = (x) => {
    const t = Math.min(1, Math.min(x, width - x) / 20);
    return Math.sqrt(Math.max(0, t * (2 - t)));
  };
  const topAt = (i) => {
    const k = roundOff(Math.min(width, i * COL));
    return edge - snow[i] * k + (1 - k) * 11;
  };
  const bottomAt = (x) => edge + 3 + Math.sin(x / 19) * 1.3 + Math.sin(x / 43) * 1.5 + (1 - roundOff(x)) * 9;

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

    ctx.beginPath();
    ctx.moveTo(0, topAt(0));
    for (let i = 1; i < snow.length; i += 1) ctx.lineTo(Math.min(width, i * COL), topAt(i));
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
    for (let i = 0; i < snow.length; i += 1) snow[i] += (target[i] - snow[i]) * dt * 0.07;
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
      sizeWatch.disconnect();
      screenWatch.disconnect();
      document.removeEventListener('visibilitychange', update);
    },
  };
}
