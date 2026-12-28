import { calm } from './birthday';

const COLORS = ['#F05A36', '#F2B33D', '#2BB39A', '#3C8FD0', '#8A6BE0', '#FF8FA3'];
let running = null; // one canvas at a time

/** Two party poppers from the lower corners. Nothing for people who turn animations off. */
export function throwConfetti() {
  if (calm()) return;
  running?.();
  const canvas = document.createElement('canvas');
  canvas.className = 'bday-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const [w, h] = [window.innerWidth, window.innerHeight];
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const count = w < 700 ? 90 : 170;
  const pieces = Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0;
    const power = h * (0.9 + Math.random() * 0.75);
    const angle = (left ? -1 : 1) * (0.12 + Math.random() * 0.6); // away from straight up
    return {
      x: left ? 0 : w, y: h * 0.95,
      vx: -Math.sin(angle) * power * Math.min(1, w / 900 + 0.25), vy: -Math.cos(angle) * power,
      size: 6 + Math.random() * 7, spin: Math.random() * 6, turn: 3 + Math.random() * 7,
      color: COLORS[i % COLORS.length], round: i % 5 === 0,
    };
  });
  let frame = 0;
  let last = performance.now();
  const start = last;
  const stop = () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    running = null;
  };
  const draw = (now) => {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    const age = (now - start) / 1000;
    if (age > 5) { stop(); return; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = Math.min(1, (5 - age) / 0.8);
    pieces.forEach((p) => {
      p.vx *= 1 - 1.1 * dt;
      p.vy = Math.min(p.vy + h * 0.95 * dt, h * 0.28); // paper falls slowly
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.spin += p.turn * dt;
      ctx.save();
      ctx.translate(p.x + Math.sin(p.spin) * 6, p.y);
      ctx.rotate(p.spin);
      ctx.scale(1, Math.cos(p.spin * 1.4));
      ctx.fillStyle = p.color;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, 7); ctx.fill(); } else ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      ctx.restore();
    });
    frame = requestAnimationFrame(draw);
  };
  running = stop;
  frame = requestAnimationFrame(draw);
}
