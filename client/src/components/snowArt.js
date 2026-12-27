// Original artwork for the special things people build (recognise in
// snowBuild.js). Each is drawn around the balls it was built from, in px, with
// 0,0 in the middle of the build on the ground. The balls it replaces are
// hidden, but can still be grabbed.
import { columnsOf } from './snowBuild';

const INK = '#1B2B3C';
const LINE = '#8FB4D2';
const SHADE = '#DCEBF7';
const n = (value) => Number(value.toFixed(1));

const eye = (x, y, r = 1.7) => `<circle class="sf-eye" cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${INK}" />`;
const snow = (x, y, rx, ry = rx) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="#fff" stroke="${LINE}" stroke-width="1.2" />`;

function igloo({ left, right, top }) {
  const w = (right - left) / 2 + 3;
  const h = (-top + 2) / 0.75;
  const arc = (k) => `<path d="M${n(-w * Math.sqrt(1 - k * k * 0.92))},${n(top * k)} Q0,${n(top * k - 5)} ${n(w * Math.sqrt(1 - k * k * 0.92))},${n(top * k)}" />`;
  return {
    say: ['Knock, knock', 'Cosy in here', 'Shoes off, please'],
    svg: `
    <path d="M${n(-w)},2 C${n(-w)},${n(-h)} ${n(w)},${n(-h)} ${n(w)},2 Z" fill="#fff" stroke="${LINE}" stroke-width="1.4" />
    <path d="M${n(w * 0.35)},2 C${n(w * 0.75)},${n(-h * 0.35)} ${n(w * 0.55)},${n(-h * 0.62)} ${n(w * 0.2)},${n(-h * 0.73)} C${n(w * 0.8)},${n(-h * 0.7)} ${n(w)},${n(-h * 0.4)} ${n(w)},2 Z" fill="${SHADE}" />
    <g fill="none" stroke="#A9C8DF" stroke-width="1.1">${arc(0.27)}${arc(0.54)}${arc(0.8)}
      <path d="M-24,0 V-11 M-10,-13 V-24 M-28,-13 V-22 M-17,-26 V-35 M2,-26 V-37 M18,-26 V-35 M-6,-38 V-44" /></g>
    <path d="M-8,3 V-10 Q-8,-23 7,-23 Q22,-23 22,-10 V3 Z" fill="#fff" stroke="${LINE}" stroke-width="1.4" />
    <path d="M-2.5,3 V-9 Q-2.5,-17 7,-17 Q16.5,-17 16.5,-9 V3 Z" fill="#7A3E12" />
    <path class="sf-glow" d="M-2.5,3 V-9 Q-2.5,-17 7,-17 Q16.5,-17 16.5,-9 V3 Z" fill="#FFC14D" />
    <path class="sf-glow" d="M-4,3 L-14,9 H28 L18,3 Z" fill="#FFC14D" opacity=".35" />`,
  };
}

function tree({ left, right, top }) {
  const w = (right - left) / 2;
  const high = -top + 14;
  const tier = (from, to, half) => {
    const y0 = -high * from;
    const y1 = -high * to;
    const drip = (k) => `${n(half * k)},${n(y0 + (Math.abs(k) > 0.6 ? 0 : 4))}`;
    return `<path d="M0,${n(y1)} Q${n(half * 0.35)},${n((y0 + y1) / 2)} ${n(half)},${n(y0)} Q${drip(0.55)} ${n(half * 0.3)},${n(y0 + 1)} Q0,${n(y0 + 6)} ${n(-half * 0.3)},${n(y0 + 1)} Q${drip(-0.55)} ${n(-half)},${n(y0)} Q${n(-half * 0.35)},${n((y0 + y1) / 2)} 0,${n(y1)} Z" fill="#1F7A5C" stroke="#155943" stroke-width="1" />
      <path d="M0,${n(y1)} Q${n(half * 0.35)},${n((y0 + y1) / 2)} ${n(half)},${n(y0)} Q${n(half * 0.6)},${n(y0 - 9)} ${n(half * 0.4)},${n(y0 - 5)} Q${n(half * 0.12)},${n(y0 - 14)} ${n(-half * 0.12)},${n(y0 - 7)} Q${n(-half * 0.45)},${n(y0 - 13)} ${n(-half)},${n(y0)} Q${n(-half * 0.35)},${n((y0 + y1) / 2)} 0,${n(y1)} Z" fill="#fff" opacity=".93" />`;
  };
  const light = (x, y, colour, i) => `<circle class="sf-light" style="animation-delay:${i * -0.45}s" cx="${n(x * w)}" cy="${n(-high * y)}" r="2.6" fill="${colour}" />`;
  return {
    say: ['Smells like pine', 'Merge branches here', 'A balanced tree!'],
    svg: `<rect x="-5" y="-10" width="10" height="12" rx="2" fill="#7A4A2A" />
    ${tier(0.1, 0.56, w)}${tier(0.38, 0.8, w * 0.76)}${tier(0.64, 1, w * 0.52)}
    <g class="sf-festive">${light(-0.6, 0.12, '#FFC83D', 0)}${light(-0.1, 0.07, '#F2555A', 1)}${light(0.5, 0.11, '#4DA3FF', 2)}${light(-0.35, 0.39, '#4DA3FF', 3)}${light(0.25, 0.37, '#FFC83D', 4)}${light(0, 0.64, '#F2555A', 5)}
      <path class="sf-star" d="M0,${n(-high - 9)} l2.6,5.6 6,.7 -4.5,4.1 1.2,6 -5.3,-3 -5.3,3 1.2,-6 -4.5,-4.1 6,-.7 Z" fill="#FFC83D" stroke="#D99A12" stroke-width=".8" /></g>`,
  };
}

function castle({ parts, left, right }) {
  const columns = columnsOf(parts.map((p) => p.ball)).map((c) => c.map((ball) => parts.find((p) => p.ball === ball)));
  const roof = (c) => c[c.length - 1].y - c[c.length - 1].r;
  const teeth = (x0, x1, y) => {
    const count = Math.max(2, Math.round((x1 - x0) / 9));
    const w = (x1 - x0) / (count * 2 - 1);
    return Array.from({ length: count }, (_, i) => `<rect x="${n(x0 + i * 2 * w)}" y="${n(y - 6)}" width="${n(w)}" height="7" fill="#fff" stroke="${LINE}" stroke-width="1" />`).join('');
  };
  const wallTop = Math.max(...columns.slice(1, -1).map(roof));
  const tower = (c, flag) => {
    const r = Math.max(...c.map((p) => p.r)) + 1;
    const x = c[0].x;
    const y = roof(c) + 3;
    return `${teeth(x - r - 2, x + r + 2, y)}
      <rect x="${n(x - r)}" y="${n(y)}" width="${n(r * 2)}" height="${n(2 - y)}" fill="#fff" stroke="${LINE}" stroke-width="1.3" />
      <rect x="${n(x + r * 0.35)}" y="${n(y + 1)}" width="${n(r * 0.6)}" height="${n(-y)}" fill="${SHADE}" />
      <path d="M${n(x - 3)},${n(y + 16)} v-5 q3,-5 6,0 v5 Z" fill="#35506B" />
      ${flag ? `<path d="M${n(x)},${n(y - 5)} V${n(y - 26)}" stroke="#7A4A2A" stroke-width="1.8" stroke-linecap="round" /><path class="sf-flag" d="M${n(x + 0.8)},${n(y - 26)} q6,-3 11,0 t10,0 v11 q-5,3 -10,0 t-11,0 Z" fill="#F0692E" />` : ''}`;
  };
  const a = columns[0][0].x;
  const b = columns[columns.length - 1][0].x;
  const middle = (left + right) / 2;
  return {
    say: ['Who goes there?', 'Halt! Password?', 'Winter is here'],
    svg: `${teeth(a, b, wallTop + 2)}<rect x="${n(a)}" y="${n(wallTop + 2)}" width="${n(b - a)}" height="${n(-wallTop)}" fill="#F1F8FE" stroke="${LINE}" stroke-width="1.3" />
    <path d="M${n(middle - 6)},2 v-9 q6,-9 12,0 v9 Z" fill="#7A4A2A" stroke="#5B3417" /><path d="M${n(middle)},1 v-12" stroke="#5B3417" />
    ${tower(columns[0], true)}${tower(columns[columns.length - 1], false)}`,
  };
}

function cat({ parts, main }) {
  const body = main;
  const head = parts.find((p) => p !== main);
  const R = body.r;
  const r = head.r;
  const ear = (side) => `<path d="M${n(side * r * 0.95)},${n(-r * 0.35)} L${n(side * r * 0.8)},${n(-r * 1.5)} L${n(side * r * 0.12)},${n(-r * 0.88)} Z" fill="#fff" stroke="${LINE}" stroke-width="1.2" stroke-linejoin="round" /><path d="M${n(side * r * 0.75)},${n(-r * 0.65)} L${n(side * r * 0.72)},${n(-r * 1.18)} L${n(side * r * 0.36)},${n(-r * 0.86)} Z" fill="#F7B7C0" />`;
  return {
    say: ['Prrrr', 'Mrrp?', 'Five more minutes'],
    svg: `<g class="sf-tail" style="transform-origin:${n(body.x - R * 0.8)}px -5px"><path d="M${n(body.x - R * 0.7)},-4 q${n(-R * 0.9)},2 ${n(-R * 0.85)},${n(-R * 0.75)} q0,-9 8,-8" fill="none" stroke="${LINE}" stroke-width="10" stroke-linecap="round" /><path d="M${n(body.x - R * 0.7)},-4 q${n(-R * 0.9)},2 ${n(-R * 0.85)},${n(-R * 0.75)} q0,-9 8,-8" fill="none" stroke="#fff" stroke-width="7.6" stroke-linecap="round" /></g>
    <g class="sf-breathe">${snow(body.x, -R * 0.78, R * 1.12, R * 0.84)}
      <path d="M${n(body.x - R * 0.2)},${n(-R * 1.55)} q3,7 0,11 M${n(body.x + R * 0.12)},${n(-R * 1.58)} q3,7 0,11 M${n(body.x - R * 0.5)},${n(-R * 1.42)} q3,6 0,10" fill="none" stroke="#B9D5EA" stroke-width="2.4" stroke-linecap="round" /></g>
    ${snow(body.x + R * 0.55, -3.4, 8, 4.4)}
    <g transform="translate(${n(head.x)},${n(-r * 0.95)})">${ear(-1)}${ear(1)}${snow(0, 0, r * 1.1, r * 0.98)}
      <g class="sf-look">${eye(-r * 0.4, -r * 0.12, 2)}${eye(r * 0.4, -r * 0.12, 2)}</g>
      <path d="M-2,${n(r * 0.18)} h4 l-2,2.6 Z" fill="#F08A98" /><path d="M0,${n(r * 0.38)} q-2.4,3 -4.6,.6 M0,${n(r * 0.38)} q2.4,3 4.6,.6" fill="none" stroke="${INK}" stroke-linecap="round" />
      <path d="M${n(-r * 0.6)},${n(r * 0.25)} l-8,-2 M${n(-r * 0.6)},${n(r * 0.42)} l-8,1.4 M${n(r * 0.6)},${n(r * 0.25)} l8,-2 M${n(r * 0.6)},${n(r * 0.42)} l8,1.4" stroke="#7E9BB5" stroke-width=".9" stroke-linecap="round" /></g>`,
  };
}

function duck({ x, r }, i) {
  const small = i > 0;
  return `<g class="sf-waddle" style="animation-delay:${i * -0.17}s;transform-origin:${n(x)}px 0"><g transform="translate(${n(x)},0) scale(${n(r / 14)})">
    <path d="M-15,-13 q-6,-2 -7,-7 q5,1 9,3 Q-6,-20 3,-17 Q13,-15 13,-8 Q12,1 -2,1 Q-14,1 -15,-13 Z" fill="${small ? '#FFE48A' : '#fff'}" stroke="${small ? '#D9B23C' : LINE}" stroke-width="1.2" stroke-linejoin="round" />
    <path d="M-8,-11 q7,-4 11,1 q-4,6 -11,-1 Z" fill="${small ? '#F8CF55' : SHADE}" />
    <path d="M17,-23 q8,0 8,3 q-3,3 -9,2 Z" fill="#F59331" stroke="#D9731A" stroke-width=".8" />
    <circle cx="10" cy="-22" r="8.6" fill="${small ? '#FFE48A' : '#fff'}" stroke="${small ? '#D9B23C' : LINE}" stroke-width="1.2" />
    <circle cx="13" cy="-24" r="1.7" fill="${INK}" />
    ${small ? '' : '<path d="M3,-15 q7,4 13,0 l1,4 q-8,4 -15,0 Z" fill="#F0692E" />'}</g></g>`;
}

const ducks = ({ parts }) => ({
  say: ['Quack!', 'Quack quack', 'Rubber duck debugging?'],
  svg: [...parts].sort((a, b) => b.x - a.x).map(duck).join(''),
});

function worm({ parts }) {
  const row = [...parts].sort((a, b) => a.x - b.x);
  const head = row.pop();
  const r = head.r * 1.12;
  const segment = (p, i) => `<g class="sf-wriggle" style="animation-delay:${i * -0.22}s">${snow(p.x, -p.r * 0.92, p.r * 1.08, p.r * 0.96)}<path d="M${n(p.x + p.r * 0.2)},${n(-p.r * 1.75)} q${n(p.r * 0.6)},${n(p.r * 0.9)} 0,${n(p.r * 1.6)}" fill="none" stroke="${['#F7B7C0', '#A6D8F0'][i % 2]}" stroke-width="3" stroke-linecap="round" opacity=".8" /></g>`;
  return {
    say: ['Wriggle, wriggle', 'I eat bugs', 'Is that the edge?'],
    svg: `${row.map(segment).join('')}<g class="sf-head" style="transform-origin:${n(head.x - r * 0.7)}px ${n(-r)}px"><g transform="translate(${n(head.x)},${n(-r * 1.05)})">
      <path d="M-4,${n(-r * 0.9)} q-3,-9 -8,-10 M4,${n(-r * 0.9)} q3,-9 8,-10" fill="none" stroke="#7A4A2A" stroke-width="1.7" stroke-linecap="round" /><circle cx="-12" cy="${n(-r * 0.9 - 10)}" r="2.6" fill="#F0692E" /><circle cx="12" cy="${n(-r * 0.9 - 10)}" r="2.6" fill="#F0692E" />
      ${snow(0, 0, r)}
      <g fill="#EAF6FF" stroke="${INK}" stroke-width="1.5"><circle cx="-4" cy="-2" r="5" /><circle cx="8" cy="-2" r="5" /><path d="M1,-2 h2 M-9,-3 l-4,-2" /></g>
      <g class="sf-look">${eye(-3.4, -1.8)}${eye(8.4, -1.8)}</g><path d="M-2,7 q4,4 8,0" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" /></g></g>`,
  };
}

// The snowman keeps his own balls (with a face, see BALL in snowPlay.js). Only
// the ball beside him turns into the laptop.
function programmer({ main }) {
  const { x, r } = main;
  const w = Math.max(15, r * 1.25);
  const y = -w * 0.35;
  return {
    hide: [main.ball],
    say: ['It works on my snow', 'Missing semicolon…', 'One more commit'],
    svg: `<g transform="translate(${n(x)},0)">${snow(0, -2, w * 0.95, 5)}
      <path d="M${n(-w * 0.95)},-5 H${n(w * 0.8)} l3,4 H${n(-w * 0.95 - 3)} Z" fill="#B8C7D8" stroke="#7E93A8" />
      <path d="M${n(w * 0.72)},-5 L${n(w * 1.02)},${n(y - w * 0.95)} H${n(-w * 0.62)} L${n(-w * 0.86)},-5 Z" fill="${INK}" stroke="#7E93A8" stroke-width="1.4" stroke-linejoin="round" />
      <g class="sf-code" stroke-width="1.8" stroke-linecap="round"><path d="M${n(-w * 0.42)},${n(y - w * 0.68)} h${n(w * 0.5)}" stroke="#7FE7F5" /><path d="M${n(-w * 0.36)},${n(y - w * 0.4)} h${n(w * 0.85)}" stroke="#FFC83D" /><path d="M${n(-w * 0.5)},${n(y - w * 0.12)} h${n(w * 0.6)}" stroke="#7BE495" /></g></g>
      <g class="sf-bug" transform="translate(${n(x)},${n(y - w * 1.2)})"><ellipse rx="4.6" ry="3.6" cy="-5" fill="#D42F3A" /><path d="M0,-8.6 V-1.4 M-4,-7 l-3,-2 M-4.4,-4 l-3,1 M4,-7 l3,-2 M4.4,-4 l3,1" stroke="${INK}" stroke-width="1" stroke-linecap="round" /></g>`,
  };
}

// Small, middle, big: he stands on his head.
function handstand({ parts }) {
  const [head, middle, top] = [...parts].sort((a, b) => b.y - a.y);
  const foot = (side) => `<g class="sf-kick ${side < 0 ? 'is-left' : ''}" style="transform-origin:${n(top.x + side * top.r * 0.45)}px ${n(top.y - top.r * 0.8)}px"><path d="M${n(top.x + side * top.r * 0.45)},${n(top.y - top.r * 0.75)} l${side * 3},-15" stroke="#7A4A2A" stroke-width="3" stroke-linecap="round" /><path d="M${n(top.x + side * (top.r * 0.45 + 3) - 4)},${n(top.y - top.r * 0.75 - 13)} v-7 q0,-3 4,-3 h5 q4,0 4,4 q0,3 -4,3 h-2 v3 Z" fill="#3B6EC2" stroke="#28508F" /></g>`;
  const arm = (side) => `<path d="M${n(middle.x + side * middle.r * 0.8)},${n(middle.y)} L${n(middle.x + side * (middle.r + 13))},-1 m0,0 l${side * 5},-3 m${side * -5},3 l${side * 4},3" />`;
  return {
    hide: [],
    say: ['Everything is fine', 'Stack overflow!', 'Who flipped the page?'],
    svg: `<g fill="none" stroke="#7A4A2A" stroke-width="2.6" stroke-linecap="round">${arm(-1)}${arm(1)}</g>${foot(-1)}${foot(1)}
      <g fill="${INK}"><circle cx="${n(top.x)}" cy="${n(top.y + 5)}" r="1.9" /><circle cx="${n(top.x)}" cy="${n(top.y - 4)}" r="1.9" /><circle cx="${n(middle.x)}" cy="${n(middle.y)}" r="1.8" /></g>
      <path d="M${n(head.x - head.r * 0.9)},${n(head.y - head.r * 0.62)} q${n(head.r * 0.9)},-5 ${n(head.r * 1.8)},0 v5 q${n(-head.r * 0.9)},-5 ${n(-head.r * 1.8)},0 Z" fill="#F0692E" />
      <g transform="translate(${n(head.x)},${n(head.y)}) rotate(180)"><g class="sf-look">${eye(-4, -5, 1.8)}${eye(4, -5, 1.8)}</g><path d="M-1,-2.6 L11,-0.4 L-1,1 Z" fill="#F59331" /></g>
      <path d="M${n(head.x + head.r + 14)},2 h20 v-3 h-4 v-10 h-12 v10 h-4 Z" fill="${INK}" stroke="#40566E" stroke-width=".8" /><path d="M${n(head.x + head.r + 18)},-3.4 h12" stroke="#F0692E" stroke-width="2.4" />`,
  };
}

const ART = { igloo, tree, castle, cat, ducks, worm, programmer, handstand };
export const SAY = ['Brrr!', 'Nice scarf, right?', 'Carrot, anyone?']; // a plain snowman

/**
 * What to show for a build: { html, hide, say }, or null when its balls say it
 * all. x0: the middle of the build along the bank.
 */
export function drawBuild({ kind, way, main }, balls, x0) {
  if (!ART[kind]) return null;
  // Drawn facing right, then turned round. A castle or tree has no other side.
  // Drawn for balls of 13 px, then made larger or smaller.
  const size = [...balls].sort((a, b) => a.r - b.r)[balls.length >> 1].r / 13;
  const k = kind === 'cat' || kind === 'programmer' ? balls.reduce((least, b) => Math.min(least, b.r), 99) / 13 : size;
  const parts = balls.map((ball) => ({ ball, x: ((ball.lx - x0) * way) / k, y: -ball.h / k, r: ball.r / k }));
  const art = ART[kind]({
    parts,
    main: parts.find((p) => p.ball === main),
    left: Math.min(...parts.map((p) => p.x - p.r)),
    right: Math.max(...parts.map((p) => p.x + p.r)),
    top: Math.min(...parts.map((p) => p.y - p.r)),
  });
  return {
    html: `<svg viewBox="-100 -150 200 160" focusable="false"><g transform="scale(${n(way * k * 100) / 100},${n(k * 100) / 100})">${art.svg}</g></svg>`,
    hide: art.hide || balls,
    say: art.say,
  };
}
