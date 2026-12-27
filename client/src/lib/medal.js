// The First Commit 2027 medal, drawn in code. The front and back are drawn as a
// height map (light = raised). From it come the picture on the certificate
// (medalImage) and the surface of the 3D medal (components/medalScene.js).

// From deep shadow to highlight. Places 4 to 10 have a steel seal on their
// certificate; only the first three have a medal.
const METALS = {
  gold: ['#3f2503', '#8d5a0c', '#d9992a', '#f7cf6b', '#fff6d6'],
  silver: ['#2b303a', '#66707f', '#a9b3c2', '#dde4ee', '#ffffff'],
  bronze: ['#331608', '#743b1a', '#bd7440', '#e6a873', '#ffe9d3'],
  steel: ['#080f2c', '#1d2b5c', '#3d5291', '#8296d0', '#e8eeff'],
};
export const MEDALS = { 1: 'gold', 2: 'silver', 3: 'bronze' };
export const metalFor = (place) => MEDALS[place] || 'steel';

export const FACE = 0.9; // the flat face, as a part of the whole medal; the rest is its rim

const font = (weight, size) => `${weight} ${size}px Manrope, "Segoe UI", system-ui, sans-serif`;

/** Loads the club's fonts before drawing, but never waits long (offline, app). */
export function fontsReady(text = '') {
  const load = [font(800, 40), '500 20px "DM Sans"', '700 20px "DM Sans"'].map((f) => document.fonts?.load(f, `${text}Ab1`));
  return Promise.race([Promise.allSettled(load), new Promise((resolve) => { setTimeout(resolve, 3000); })]);
}

// Text along a circle, reading outwards at the top or inwards at the bottom.
function arcText(ctx, text, radius, bottom, spacing) {
  const letters = [...text].map((letter) => ({ letter, w: ctx.measureText(letter).width + spacing }));
  let angle = -letters.reduce((sum, l) => sum + l.w, 0) / 2 / radius;
  letters.forEach(({ letter, w }) => {
    ctx.save();
    ctx.rotate((bottom ? -1 : 1) * (angle + w / 2 / radius));
    ctx.fillText(letter, 0, bottom ? radius : -radius);
    ctx.restore();
    angle += w / radius;
  });
}

function drawFront(ctx, r) {
  // The CodeSphere mark: a C around a globe, with an orbit across it.
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.45, Math.PI * 0.27, Math.PI * 1.73);
  ctx.stroke();
  ctx.save();
  ctx.rotate(-0.33);
  ctx.lineWidth = r * 0.026;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.67, r * 0.16, 0, Math.PI * -0.06, Math.PI * 1.06);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 0.655, -r * 0.045, r * 0.05, 0, 7);
  ctx.fill();
  ctx.restore();
  ctx.font = font(800, r * 0.135);
  arcText(ctx, 'CODESPHERE', r * 0.78, false, r * 0.036);
  arcText(ctx, 'FIRST COMMIT 2027', r * 0.78, true, r * 0.022);
}

function drawBack(ctx, r, { place, line }) {
  ctx.font = font(800, r * 0.74);
  ctx.fillText(String(place), 0, -r * 0.09);
  ctx.font = `700 ${r * 0.18}px ui-monospace, "Cascadia Code", Menlo, Consolas, monospace`;
  ctx.letterSpacing = `${r * 0.022}px`;
  ctx.fillText(line || '2027', r * 0.011, r * 0.4);
  ctx.letterSpacing = '0px';
  ctx.font = font(800, r * 0.135);
  arcText(ctx, 'THE LOST COMMIT', r * 0.78, false, r * 0.026);
  arcText(ctx, 'RESTORED', r * 0.78, true, r * 0.036);
}

function blur(values, size, radius) {
  const out = new Float32Array(values.length);
  const span = radius * 2 + 1;
  const pass = (from, to, step, jump) => {
    for (let row = 0; row < size; row += 1) {
      const start = row * jump;
      let sum = 0;
      for (let i = -radius; i <= radius; i += 1) sum += from[start + Math.min(size - 1, Math.max(0, i)) * step];
      for (let i = 0; i < size; i += 1) {
        to[start + i * step] = sum / span;
        sum += from[start + Math.min(size - 1, i + radius + 1) * step] - from[start + Math.max(0, i - radius) * step];
      }
    }
  };
  pass(values, out, 1, size);
  pass(out, values, size, 1);
}

// Heights from 0 (field) to about 1 (highest), for a square of size x size.
function heights(size, { back = false, place = 1, line = '' }) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const r = (size / 2) * FACE;
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = '#b8b8b8';
  ctx.strokeStyle = '#b8b8b8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (back) drawBack(ctx, r, { place, line }); else drawFront(ctx, r);
  // A ring of beads just inside the rim.
  for (let i = 0; i < 96; i += 1) {
    const a = (i / 96) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.945, Math.sin(a) * r * 0.945, r * 0.018, 0, 7);
    ctx.fill();
  }
  const pixels = ctx.getImageData(0, 0, size, size).data;
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i += 1) h[i] = pixels[i * 4] / 255;
  const soft = Math.max(1, Math.round(size / 420));
  blur(h, size, soft);
  blur(h, size, soft);

  if (!back) {
    // The globe is a true dome, with </> cut into it.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, size, size);
    ctx.translate(size / 2, size / 2);
    ctx.strokeStyle = '#fff';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = r * 0.045;
    ctx.beginPath();
    [[[-0.1, -0.085], [-0.185, 0], [-0.1, 0.085]], [[0.1, -0.085], [0.185, 0], [0.1, 0.085]], [[0.035, -0.115], [-0.035, 0.115]]]
      .forEach((points) => points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * r, y * r)));
    ctx.stroke();
    const cut = ctx.getImageData(0, 0, size, size).data;
    const c = new Float32Array(size * size);
    for (let i = 0; i < c.length; i += 1) c[i] = cut[i * 4] / 255;
    blur(c, size, soft);
    const globe = r * 0.335;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const d = Math.hypot(x - size / 2, y - size / 2) / globe;
        if (d < 1) {
          const i = y * size + x;
          h[i] = Math.max(h[i], Math.sqrt(1 - d * d) * 1.5) - c[i] * 0.42;
        }
      }
    }
  }
  return h;
}

// The slope of the surface at a point: [x, y], with y pointing up.
function slope(h, size, x, y, strength) {
  const at = (px, py) => h[Math.min(size - 1, Math.max(0, py)) * size + Math.min(size - 1, Math.max(0, px))];
  const k = (strength * size) / 1024;
  return [(at(x - 1, y) - at(x + 1, y)) * k, (at(x, y + 1) - at(x, y - 1)) * k];
}

/** What three.js needs for one side: a normal map, and a map of how light and polished it is. */
export function medalMaps(size, options) {
  const h = heights(size, options);
  const make = () => { const c = document.createElement('canvas'); c.width = size; c.height = size; return c; };
  const [normal, polish] = [make(), make()];
  const [nCtx, sCtx] = [normal.getContext('2d'), polish.getContext('2d')];
  const n = nCtx.createImageData(size, size);
  const s = sCtx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const [nx, ny] = slope(h, size, x, y, 7);
      const length = Math.hypot(nx, ny, 1);
      n.data[i * 4] = (nx / length) * 127.5 + 127.5;
      n.data[i * 4 + 1] = (ny / length) * 127.5 + 127.5;
      n.data[i * 4 + 2] = (1 / length) * 127.5 + 127.5;
      n.data[i * 4 + 3] = 255;
      // Red is how much light gets in (less in the field, so the relief stands
      // out), green the roughness (a matt field, polished relief), blue the metalness.
      const raised = Math.min(1, Math.max(0, h[i] * 2));
      s.data[i * 4] = 96 + raised * 159;
      s.data[i * 4 + 1] = 128 - raised * 16;
      s.data[i * 4 + 2] = 255;
      s.data[i * 4 + 3] = 255;
    }
  }
  nCtx.putImageData(n, 0, 0);
  sCtx.putImageData(s, 0, 0);
  return { normal, polish };
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The front of the medal as a picture on a canvas, for the certificate. */
export function medalImage(size, place) {
  const ramp = METALS[metalFor(place)].map(rgb);
  const h = heights(size, {});
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const half = size / 2;
  const edge = 1.5 / half;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = (x + 0.5 - half) / half;
      const py = (y + 0.5 - half) / half;
      const d = Math.hypot(px, py);
      if (d < 1) {
        const i = y * size + x;
        let [nx, ny] = slope(h, size, x, y, 5);
        if (d > FACE) { // the rounded rim
          const turn = ((d - (1 + FACE) / 2) / ((1 - FACE) / 2)) * 1.5;
          nx = (px / d) * turn;
          ny = (-py / d) * turn;
        }
        const length = Math.hypot(nx, ny, 1);
        // Light from the top left, and a soft band across the metal as if it
        // reflected a bright room.
        const light = (-nx * 0.5 + ny * 0.62 + 0.6) / length;
        const band = 0.1 * Math.sin((px * 0.8 + py) * 3.1 + 0.9 + nx * 0.8);
        const t = Math.min(0.999, Math.max(0, 0.13 + light * 0.62 + band + Math.min(0.1, h[i] * 0.09))) * 4;
        const step = Math.floor(t);
        const mix = t - step;
        const [a, b] = [ramp[step], ramp[step + 1]];
        for (let c = 0; c < 3; c += 1) image.data[i * 4 + c] = a[c] + (b[c] - a[c]) * mix;
        image.data[i * 4 + 3] = 255 * Math.min(1, (1 - d) / edge);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
