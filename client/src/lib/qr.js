// Makes QR codes, for the check-in screen. Covers what a check-in link needs:
// text of up to 106 bytes, with medium error correction (sizes 1 to 6).

// For each size: error-correction bytes per block, then data bytes per block.
const SIZES = [null, [10, [16]], [16, [28]], [26, [44]], [18, [32, 32]], [24, [43, 43]], [16, [27, 27, 27, 27]]];

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// Sums in the 256-element field QR codes use.
const EXP = [];
const LOG = [];
for (let i = 0, v = 1; i < 255; i += 1) {
  EXP[i] = v;
  LOG[v] = i;
  v *= 2;
  if (v > 255) v ^= 0x11d;
}
const times = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

// Reed-Solomon: the bytes that let a scanner repair a smudged code.
function repairBytes(data, count) {
  let divisor = [1];
  for (let i = 0; i < count; i += 1) {
    const next = [...divisor, 0];
    divisor.forEach((c, k) => { next[k + 1] ^= times(c, EXP[i]); });
    divisor = next;
  }
  const rest = [...data, ...Array(count).fill(0)];
  data.forEach((_, i) => {
    const lead = rest[i];
    divisor.forEach((c, k) => { rest[i + k] ^= times(c, lead); });
  });
  return rest.slice(data.length);
}

function pack(bytes, [repairCount, blockSizes]) {
  const room = blockSizes.reduce((a, b) => a + b);
  let bits = `0100${bytes.length.toString(2).padStart(8, '0')}${bytes.map((b) => b.toString(2).padStart(8, '0')).join('')}`;
  bits += '0'.repeat(Math.min(4, room * 8 - bits.length));
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let i = 0; data.length < room; i += 1) data.push(i % 2 ? 17 : 236);

  let at = 0;
  const blocks = blockSizes.map((size) => { at += size; return data.slice(at - size, at); });
  const repairs = blocks.map((block) => repairBytes(block, repairCount));
  const mix = (lists) => lists[0].flatMap((_, i) => lists.map((list) => list[i]));
  return [...mix(blocks), ...mix(repairs)].map((b) => b.toString(2).padStart(8, '0')).join('');
}

// How hard a pattern would be to read: long runs, solid squares, shapes that
// look like a corner marker, and too much black or white.
function difficulty(grid) {
  const n = grid.length;
  const lines = [...grid.map((row) => row.join('')), ...grid.map((_, x) => grid.map((row) => row[x]).join(''))];
  let score = 0;
  lines.forEach((line) => {
    (line.match(/0{5,}|1{5,}/g) || []).forEach((run) => { score += run.length - 2; });
    for (let i = 0; i + 11 <= n; i += 1) if (['10111010000', '00001011101'].includes(line.slice(i, i + 11))) score += 40;
  });
  for (let y = 1; y < n; y += 1) for (let x = 1; x < n; x += 1) if (new Set([grid[y][x], grid[y - 1][x], grid[y][x - 1], grid[y - 1][x - 1]]).size === 1) score += 3;
  const dark = grid.flat().filter(Boolean).length / (n * n);
  return score + Math.floor(Math.abs(dark - 0.5) * 20) * 10;
}

/** The squares of a QR code: rows of 1 (dark) and 0 (light), without a margin. */
export function qrSquares(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const version = SIZES.findIndex((size) => size && size[1].reduce((a, b) => a + b) >= bytes.length + 2);
  if (version < 0) throw new Error('Too long for a QR code.');
  const bits = pack(bytes, SIZES[version]);
  const n = version * 4 + 17;
  const grid = Array.from({ length: n }, () => Array(n).fill(null));
  const put = (x, y, dark) => { if (x >= 0 && y >= 0 && x < n && y < n) grid[y][x] = dark ? 1 : 0; };

  const square = (cx, cy, reach, isDark) => {
    for (let y = -reach; y <= reach; y += 1) for (let x = -reach; x <= reach; x += 1) put(cx + x, cy + y, isDark(Math.max(Math.abs(x), Math.abs(y))));
  };
  [[3, 3], [n - 4, 3], [3, n - 4]].forEach(([x, y]) => square(x, y, 4, (ring) => ring !== 2 && ring !== 4));
  if (version > 1) square(n - 7, n - 7, 2, (ring) => ring !== 1);
  for (let i = 8; i < n - 8; i += 1) {
    put(i, 6, i % 2 === 0);
    put(6, i, i % 2 === 0);
  }

  // Which mask was used, written twice beside the corner markers.
  const writeFormat = (target, mask) => {
    let rest = mask << 10;
    for (let i = 14; i >= 10; i -= 1) if (rest & (1 << i)) rest ^= 0x537 << (i - 10);
    const format = ((mask << 10) | rest) ^ 0x5412;
    for (let i = 0; i < 15; i += 1) {
      const bit = (format >> i) & 1;
      if (i < 6) target[i][8] = bit;
      else if (i < 8) target[i + 1][8] = bit;
      else target[n - 15 + i][8] = bit;
      if (i < 8) target[8][n - 1 - i] = bit;
      else target[8][i === 8 ? 7 : 14 - i] = bit;
    }
    target[n - 8][8] = 1;
  };
  writeFormat(grid, 0); // keeps the places free while the data goes in

  const free = grid.map((row) => row.map((v) => v === null));
  let next = 0;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right = 5; // the dotted line between the markers
    const up = ((right + 1) & 2) === 0;
    for (let i = 0; i < n; i += 1) {
      const y = up ? n - 1 - i : i;
      for (const x of [right, right - 1]) {
        if (free[y][x]) {
          grid[y][x] = Number(bits[next] || 0);
          next += 1;
        }
      }
    }
  }

  return MASKS
    .map((mask, id) => {
      const masked = grid.map((row, y) => row.map((v, x) => (free[y][x] && mask(x, y) ? 1 - v : v)));
      writeFormat(masked, id);
      return { masked, score: difficulty(masked) };
    })
    .reduce((best, one) => (one.score < best.score ? one : best)).masked;
}

/** The dark squares as one SVG path, inside a box of size + 8 (the margin scanners need). */
export function qrPath(text) {
  const grid = qrSquares(text);
  const path = grid.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
  return { path, size: grid.length + 8 };
}
