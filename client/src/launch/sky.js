// The fireworks: two canvases drawn every frame.
//   sky  behind the campus: rockets, bursts and their trails
//   top  in front of it: names, and the terminal's letters when it shatters
// Nothing here knows about React, the server or the clock.

const GLYPHS = ['{', '}', '<', '/>', ';', '()', '=>', '0', '1', '#', '&&', '[]'];
const HUES = [8, 28, 44, 95, 165, 195, 220, 262, 300, 332];
const MONO = 'ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace';
const TAU = Math.PI * 2;

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// A soft dot for each colour, drawn once and reused thousands of times.
function makeDots() {
  const dots = new Map();
  return (hue, light = 62) => {
    const key = `${hue}|${light}`;
    if (!dots.has(key)) {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const g = c.getContext('2d');
      const fill = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      fill.addColorStop(0, 'rgba(255,255,255,1)');
      fill.addColorStop(0.18, `hsla(${hue},100%,${Math.min(92, light + 22)}%,1)`);
      fill.addColorStop(0.42, `hsla(${hue},100%,${light}%,.42)`);
      fill.addColorStop(1, `hsla(${hue},100%,${light}%,0)`);
      g.fillStyle = fill;
      g.fillRect(0, 0, 32, 32);
      dots.set(key, c);
    }
    return dots.get(key);
  };
}

/**
 * still: no moving parts (reduced motion): bursts fade in and out in place.
 * low: a weak phone: fewer sparks.
 * onLaunch(), onBurst({ style, size }), onFlash({ hue, power, x }).
 */
export function createSky({ sky, top, still = false, low = false, onLaunch, onBurst, onFlash }) {
  const s = sky.getContext('2d');
  const t = top.getContext('2d');
  const dot = makeDots();
  let quality = low ? 0.45 : 1;
  let width = 1;
  let height = 1;
  let portrait = false;
  let sparks = [];
  let rockets = [];
  let labels = [];
  let letters = [];
  let frozen = []; // still mode
  let frame = 0;
  let last = 0;
  let slowFor = 0;
  const timers = new Set();

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    portrait = height > width;
    const dpr = Math.min(window.devicePixelRatio || 1, quality < 1 ? 1 : 1.5);
    [[sky, s, dpr], [top, t, Math.min(window.devicePixelRatio || 1, 2)]].forEach(([canvas, ctx, ratio]) => {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    });
  };

  // 0..1 across the open sky. On a wide screen the tall building covers the right.
  const skyX = (x) => width * (portrait ? 0.12 + x * 0.76 : 0.08 + x * 0.6);
  const skyY = (y) => height * (portrait ? 0.26 + y * 0.24 : 0.27 + y * 0.22);
  // A name moves down until it has room of its own.
  const addLabel = (label) => {
    const clash = (l) => l.age < 2 && Math.abs(l.x - label.x) < 88 && Math.abs(l.y - label.y) < 24;
    for (let i = 0; i < 6 && labels.some(clash); i += 1) label.y += 25;
    labels.push(label);
  };
  const unit = () => Math.min(width, height * 0.8) / 620;

  const add = (spark) => { if (sparks.length < 3200 * quality) sparks.push(spark); };

  function burst({ x, y, style = 'peony', hue = pick(HUES), size = 1, name = '', mine = false }) {
    const scale = size * unit();
    onBurst?.({ style, size, x: x / width });
    onFlash?.({ hue: style === 'willow' ? 40 : hue, power: Math.min(1, 0.45 * size), x: x / width });
    if (name) addLabel({ x, y: y + 12 * scale, name, mine, age: 0, hue });

    if (still) {
      const points = Array.from({ length: 70 }, (_, i) => {
        const a = (i / 70) * TAU * 5;
        const r = 105 * scale * (style === 'ring' ? 1 : Math.sqrt((i + 1) / 70));
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
      frozen.push({ x, y, hue: style === 'willow' ? 40 : hue, points, age: 0 });
      return;
    }

    const n = (count) => Math.max(12, Math.round(count * quality));
    if (style === 'ring') {
      const tilt = rand(0.25, 1);
      const spin = rand(0, Math.PI);
      const count = n(64);
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * TAU;
        const rx = Math.cos(a);
        const ry = Math.sin(a) * tilt;
        const v = 260 * scale;
        add({ x, y, vx: (rx * Math.cos(spin) - ry * Math.sin(spin)) * v, vy: (rx * Math.sin(spin) + ry * Math.cos(spin)) * v, hue, r: 3.4, life: rand(1.3, 1.7), age: 0, drag: 1.5, fall: 34 });
      }
      for (let i = 0; i < n(26); i += 1) {
        const a = rand(0, TAU);
        const v = rand(10, 90) * scale;
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, hue: (hue + 150) % 360, r: 2.8, life: rand(0.8, 1.4), age: 0, drag: 1.6, fall: 30, twinkle: true });
      }
      return;
    }
    if (style === 'code') {
      for (let i = 0; i < n(34); i += 1) {
        const a = rand(0, TAU);
        const v = Math.sqrt(Math.random()) * 300 * scale;
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, hue: i % 3 ? hue : (hue + 40) % 360, glyph: pick(GLYPHS), r: rand(13, 20) * Math.max(0.8, scale), life: rand(1.7, 2.5), age: 0, drag: 2.3, fall: 26 });
      }
      for (let i = 0; i < n(36); i += 1) {
        const a = rand(0, TAU);
        const v = rand(60, 330) * scale;
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, hue, r: 2.6, life: rand(0.6, 1.1), age: 0, drag: 2, fall: 40 });
      }
      return;
    }
    const willow = style === 'willow';
    const count = n(willow ? 96 : 130);
    const core = pick(HUES);
    for (let i = 0; i < count; i += 1) {
      // Points on a ball seen from the side, so the edge is crisp and the middle fuller.
      const a = rand(0, TAU);
      const z = rand(-1, 1);
      const flat = Math.sqrt(1 - z * z);
      const inner = !willow && i % 4 === 0;
      const v = (willow ? rand(170, 235) : inner ? rand(90, 130) : rand(265, 300)) * scale;
      add({
        x, y,
        vx: Math.cos(a) * flat * v,
        vy: (willow ? Math.sin(a) * flat - 0.12 : Math.sin(a) * flat) * v,
        hue: willow ? 40 : inner ? core : hue,
        r: willow ? 2.6 : 3.3,
        life: willow ? rand(2.4, 3.3) : rand(1.2, 1.9),
        age: 0,
        drag: willow ? 1.25 : 1.7,
        fall: willow ? 58 : 42,
        twinkle: willow || i % 3 === 0,
      });
    }
  }

  // x and y are 0..1 across the open sky.
  function launch({ x = Math.random(), y = Math.random(), ...rest } = {}) {
    const tx = skyX(x);
    const ty = skyY(y);
    if (still) { burst({ ...rest, x: tx, y: ty }); return; }
    if (rockets.length > 40) return;
    onLaunch?.();
    const flight = rand(0.75, 1);
    rockets.push({ x: tx + rand(-40, 40), y: height * (portrait ? 0.78 : 0.86), tx, ty, age: 0, flight, rest: { ...rest, hue: rest.hue ?? pick(HUES) } });
    const rocket = rockets[rockets.length - 1];
    rocket.x0 = rocket.x;
    rocket.y0 = rocket.y;
  }

  // Sparks fly out and gather into words, hang there, then fall.
  function write(text) {
    if (still) return;
    const c = document.createElement('canvas');
    const size = Math.min(width * (portrait ? 0.34 : 0.2), height * 0.34);
    // On a wide screen the tall building covers the right.
    c.width = Math.ceil(size * text.length * 0.72);
    c.height = Math.ceil(size * 1.1);
    const g = c.getContext('2d');
    g.font = `800 ${size}px Manrope, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height / 2, c.width);
    const { data } = g.getImageData(0, 0, c.width, c.height);
    const step = Math.max(5, Math.round(size / (20 * Math.sqrt(quality) + 4)));
    const cx = width * (portrait ? 0.5 : 0.36);
    const cy = height * 0.34;
    for (let py = 0; py < c.height; py += step) {
      for (let px = 0; px < c.width; px += step) {
        if (data[(py * c.width + px) * 4 + 3] > 120) {
          sparks.push({
            x: cx, y: cy, hue: pick([38, 44, 50, 28]), r: Math.max(2, step * 0.36), age: 0, life: rand(3.6, 4.3),
            to: [cx - c.width / 2 + px, cy - c.height / 2 + py], from: [cx, cy], hold: rand(2.7, 3.1), vx: 0, vy: 0, drag: 0.6, fall: 150, twinkle: true,
          });
        }
      }
    }
    onBurst?.({ style: 'peony', size: 1.5, x: 0.5 });
    onFlash?.({ hue: 44, power: 0.9, x: 0.5 });
  }

  // list: [{ ch, x, y, size, color }] in screen pixels.
  function shatter(list) {
    if (still) return;
    const cx = width / 2;
    const cy = height / 2;
    letters = list.slice(0, low ? 220 : 520).map((l) => {
      const dx = l.x - cx;
      const dy = l.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      const v = rand(260, 900);
      return { ...l, vx: (dx / d) * v + rand(-120, 120), vy: (dy / d) * v - rand(60, 420), spin: rand(-7, 7), angle: 0, age: 0, life: rand(1.1, 2.1) };
    });
  }

  function step(dt) {
    rockets = rockets.filter((r) => {
      r.age += dt;
      const p = Math.min(1, r.age / r.flight);
      const ease = 1 - (1 - p) ** 2.2;
      r.x = r.x0 + (r.tx - r.x0) * ease + Math.sin(r.age * 22) * 1.4;
      r.y = r.y0 + (r.ty - r.y0) * ease;
      if (p >= 1) { burst({ ...r.rest, x: r.tx, y: r.ty }); return false; }
      return true;
    });
    let kept = 0;
    for (let i = 0; i < sparks.length; i += 1) {
      const p = sparks[i];
      p.age += dt;
      if (p.age < p.life) {
        if (p.to && p.age < p.hold) {
          const k = Math.min(1, p.age / 0.75);
          const ease = 1 - (1 - k) ** 3;
          p.x = p.from[0] + (p.to[0] - p.from[0]) * ease;
          p.y = p.from[1] + (p.to[1] - p.from[1]) * ease;
        } else {
          const drag = Math.exp(-p.drag * dt);
          p.vx *= drag;
          p.vy = p.vy * drag + p.fall * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        sparks[kept] = p;
        kept += 1;
      }
    }
    sparks.length = kept;
  }

  function drawSky(dt) {
    s.globalCompositeOperation = 'destination-out';
    s.globalAlpha = 1;
    s.fillStyle = `rgba(0,0,0,${1 - Math.exp(-dt * 8.5)})`;
    s.fillRect(0, 0, width, height);
    s.globalCompositeOperation = 'lighter';
    rockets.forEach((r) => {
      const image = dot(40, 70);
      s.globalAlpha = 0.95;
      s.drawImage(image, r.x - 5, r.y - 5, 10, 10);
      s.globalAlpha = 0.5;
      s.drawImage(image, r.x - 3 + rand(-2, 2), r.y + rand(4, 14), 5, 5);
    });
    // Light adds up: a crowded sky, or a spark that hangs still, would turn white.
    const dim = 1 / (1 + sparks.length / (2600 * Math.min(1, (width * height) / 1e6)));
    for (let i = 0; i < sparks.length; i += 1) {
      const p = sparks[i];
      const left = 1 - p.age / p.life;
      let alpha = Math.min(1, left * 1.7) * (p.to ? 0.3 : dim);
      if (p.twinkle && left < 0.55) alpha *= Math.random() < 0.55 ? 1 : 0.25;
      s.globalAlpha = alpha;
      if (p.glyph) {
        s.globalAlpha = alpha * 0.45;
        s.fillStyle = `hsl(${p.hue},100%,74%)`;
        s.font = `700 ${p.r}px ${MONO}`;
        s.fillText(p.glyph, p.x - p.r * 0.4, p.y);
      } else {
        const r = p.r * (0.7 + left * 0.6) * 2;
        s.drawImage(dot(p.hue), p.x - r, p.y - r, r * 2, r * 2);
      }
    }
    s.globalAlpha = 1;
  }

  function drawFrozen(dt) {
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, width, height);
    s.globalCompositeOperation = 'lighter';
    frozen = frozen.filter((f) => {
      f.age += dt;
      if (f.age > 4) return false;
      s.globalAlpha = Math.min(1, f.age / 0.9, (4 - f.age) / 1.4) * 0.9;
      const image = dot(f.hue);
      f.points.forEach(([px, py]) => s.drawImage(image, f.x + px - 6, f.y + py - 6, 12, 12));
      return true;
    });
    s.globalAlpha = 1;
  }

  function drawTop(dt) {
    t.clearRect(0, 0, width, height);
    if (labels.length) {
      const size = Math.max(15, Math.min(22, width / 42));
      t.textAlign = 'center';
      t.textBaseline = 'top';
      labels = labels.filter((l) => {
        l.age += dt;
        if (l.age > 2.8) return false;
        t.globalAlpha = Math.min(1, l.age / 0.25, (2.8 - l.age) / 0.9);
        t.font = `700 ${l.mine ? size * 1.15 : size}px "DM Sans", system-ui, sans-serif`;
        const half = t.measureText(l.name).width / 2;
        const x = Math.max(half + 10, Math.min(width - half - 10, l.x));
        const y = l.y + (still ? 0 : l.age * 9);
        t.lineWidth = 4;
        t.lineJoin = 'round';
        t.strokeStyle = 'rgba(4,8,24,.8)';
        t.strokeText(l.name, x, y);
        t.fillStyle = l.mine ? '#ffd76b' : '#f4f7ff';
        t.fillText(l.name, x, y);
        return true;
      });
    }
    if (letters.length) {
      t.textAlign = 'center';
      t.textBaseline = 'middle';
      letters = letters.filter((l) => {
        l.age += dt;
        if (l.age > l.life) return false;
        l.vy += 620 * dt;
        l.x += l.vx * dt;
        l.y += l.vy * dt;
        l.angle += l.spin * dt;
        t.save();
        t.globalAlpha = Math.min(1, (l.life - l.age) / 0.7);
        t.translate(l.x, l.y);
        t.rotate(l.angle);
        t.font = `600 ${l.size}px ${MONO}`;
        t.fillStyle = l.color;
        t.fillText(l.ch, 0, 0);
        t.restore();
        return true;
      });
    }
    t.globalAlpha = 1;
  }

  // Too slow for two seconds: fewer sparks and fewer pixels from now on.
  function watchSpeed(raw) {
    slowFor = raw > 0.03 && raw < 0.4 ? slowFor + raw : Math.max(0, slowFor - raw);
    if (slowFor > 2 && quality > 0.3) {
      quality *= 0.6;
      slowFor = 0;
      resize();
    }
  }

  function tick(now) {
    const raw = last ? (now - last) / 1000 : 0.016;
    last = now;
    const dt = Math.min(0.04, raw);
    watchSpeed(raw);
    if (still) drawFrozen(dt);
    else {
      step(dt);
      drawSky(dt);
    }
    drawTop(dt);
    frame = requestAnimationFrame(tick);
  }

  resize();
  window.addEventListener('resize', resize);
  frame = requestAnimationFrame(tick);

  return {
    mine: new Set(), // ids of my own fireworks, so they aren't shown twice
    launch,
    write,
    shatter,
    burst: ({ x, y, ...rest }) => burst({ ...rest, x: width * x, y: height * y }),
    later(ms, fn) {
      const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
      timers.add(id);
    },
    // From a tap on the screen to 0..1 across the open sky.
    fromScreen: (px) => Math.min(1, Math.max(0, portrait ? (px / width - 0.12) / 0.76 : (px / width - 0.08) / 0.6)),
    clear() {
      timers.forEach(clearTimeout);
      timers.clear();
      sparks = [];
      rockets = [];
      labels = [];
      letters = [];
      frozen = [];
    },
    busy: () => rockets.length + sparks.length / 90,
    destroy() {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    },
  };
}
