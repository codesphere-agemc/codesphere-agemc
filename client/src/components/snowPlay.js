// Playing with the snow on the boxes (Christmas and Winter versions):
// - push the snow along with the cursor and it rolls up into a snowball;
// - grab a snowball (or a fistful of snow), carry it, drop it or throw it;
// - two balls on top of each other get a face, three make a snowman;
// - a fourth ball, or a hard throw, knocks it down into a heap.
// - on a button only a drag plays: a plain click or tap still presses it.
// On touch screens a sideways swipe rolls the snow, a tap makes a snowball hop
// out, and a finger drags or throws a ball. Snow is too thin for a finger, so
// each bank gets a taller see-through strip that feels the touches.
//
// A bank of snow is { box, canvas, button, max, edge(), width(), snow(), changed() }:
// max is the deepest it can be, edge() how far the box's top edge is below the
// top of the canvas, snow() its depths (snowBank.js), and changed() is called
// after this file has moved some of them.
import { addHeap, columnAt, takeSnow, throwSnow } from './snowBank';

const BIGGEST = 23; // Radius of the largest ball, px.
const SMALLEST = 6;
const BIGGEST_ON_BUTTON = 10;
const DRAG = 5; // Moved this far, a press on a button is a drag, px.
const MOST_BALLS = 36;
const GRAVITY = 1500; // px per second²
const LIFT = 30; // A dragged ball floats this far above the finger, which would hide it.
const HARD = 950; // Balls this fast burst, and knock snowmen down (px per second).

// Where snow can't be touched. Not every <header>: pages use it for their top section.
const OFF_LIMITS = '.codesphere-navbar, .codesphere-mobile-menu, [role="dialog"], [aria-modal="true"]';

const banks = new Set();
let stacks = []; // { bank, x, balls: [bottom, ..., top], fallsAt }
let flying = [];
let held = null; // { ball, x, y, id, lift }
let rolling = null; // the stack (of one ball) the cursor is pushing
let cursor = null; // { x, y, target }
let before = null; // the cursor at the last look
let gathered = null; // { bank, area, way } snow pushed together, not yet a ball
let pressed = null; // the mouse went down on a button's snow: { id, x, y }
let tapped = null; // a finger on the snow: { id, bank, x, y, at, swiping }
let layer = null;
let raf = 0;
let last = 0;
let queued = false;

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const radiusOf = (area) => Math.sqrt(area / Math.PI);
const areaOf = (r) => Math.PI * r * r;
const biggestOn = (bank) => (bank.button ? BIGGEST_ON_BUTTON : BIGGEST);
const root = () => document.documentElement;

/* ---------- Banks on the screen ---------- */

function placeOf(bank) {
  const r = bank.canvas.getBoundingClientRect();
  return { left: r.left, width: r.width, edge: r.top + bank.edge() };
}
const depthAt = (bank, x) => bank.snow()[columnAt(bank.snow(), x)] || 0;

// Is a point in the snow? (some slack makes a thin layer easier to hit)
function bankAt(x, y) {
  for (const bank of banks) {
    const p = placeOf(bank);
    if (!p.width || x < p.left || x > p.left + p.width || y > p.edge + 4) continue;
    if (y >= p.edge - depthAt(bank, x - p.left) - 3) return { bank, p };
  }
  return null;
}

// The snow must not get in the way of a link or button that isn't its own box.
function mayGrab(target, { bank, p }, y) {
  if (!target?.closest || target.closest(OFF_LIMITS)) return false;
  const control = target.closest('a, button, input, textarea, select, label, [contenteditable="true"]');
  if (!control || control === bank.box || control.contains(bank.box)) return true;
  return bank.box.contains(control) && y <= p.edge + 4;
}

/* ---------- Balls ---------- */

// Original artwork, drawn around the centre in a 100 x 100 box.
const BALL = `<svg viewBox="-50 -50 100 100" focusable="false">
  <g class="sb-arms" stroke="#7A4A2A" stroke-width="5" stroke-linecap="round" fill="none">
    <path d="M-40,-8 L-74,-30 M-62,-22 L-68,-38" /><path d="M40,-8 L74,-30 M62,-22 L76,-16" />
  </g>
  <g class="sb-snow">
    <path d="M-6,-50 C16,-53 36,-42 45,-22 C53,-3 50,20 35,36 C20,51 -7,53 -26,43 C-45,32 -52,10 -48,-13 C-44,-34 -27,-47 -6,-50 Z" fill="#FFFFFF" stroke="#8FB4D2" stroke-width="2.5" />
    <path d="M45,-22 C53,-3 50,20 35,36 C20,51 -7,53 -26,43 C2,40 30,18 45,-22 Z" fill="#DCEBF7" />
    <path d="M-30,-22 l9,-7 M-12,14 l8,3 M14,-26 l6,4" stroke="#D3E5F3" stroke-width="3" stroke-linecap="round" />
  </g>
  <g class="sb-buttons" fill="#1B2B3C"><circle cy="-8" r="5" /><circle cy="16" r="5" /></g>
  <g class="sb-scarf" fill="#F0692E">
    <path d="M14,34 L32,36 L34,82 L18,84 Z" fill="#D9531E" /><path d="M-42,28 Q0,54 42,28 L45,45 Q0,70 -45,45 Z" />
  </g>
  <g class="sb-face">
    <g fill="#1B2B3C"><circle cx="-14" cy="-8" r="5.5" /><circle cx="14" cy="-8" r="5.5" /></g>
    <path d="M-3,2 L34,9 L-3,13 Z" fill="#F59331" />
  </g>
  <g class="sb-hat sb-santa">
    <path d="M-38,-30 Q-26,-84 12,-80 Q48,-76 58,-36 Q36,-56 34,-30 Z" fill="#D42F3A" />
    <rect x="-46" y="-40" width="90" height="18" rx="9" fill="#FFFFFF" stroke="#CFE2F0" stroke-width="2" /><circle cx="58" cy="-32" r="11" fill="#FFFFFF" stroke="#CFE2F0" stroke-width="2" />
  </g>
  <g class="sb-hat sb-beanie">
    <path d="M-38,-28 Q-36,-74 0,-74 Q36,-74 38,-28 Z" fill="#3B6EC2" />
    <rect x="-46" y="-40" width="92" height="18" rx="9" fill="#8FB6EA" /><circle cy="-78" r="11" fill="#FFFFFF" stroke="#CFE2F0" stroke-width="2" />
  </g>
</svg>`;

function resizeBall(ball, r) {
  ball.r = Math.min(BIGGEST, r);
  ball.el.style.width = `${ball.r * 2}px`;
  ball.el.style.height = `${ball.r * 2}px`;
}

function newBall(r) {
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'snow-play';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
  }
  const el = document.createElement('div');
  el.className = 'snow-ball';
  el.innerHTML = BALL;
  const ball = { el, r, x: 0, y: 0, vx: 0, vy: 0, turn: Math.random() * 360, lean: 0 };
  ball.snow = el.querySelector('.sb-snow');
  el.addEventListener('pointerdown', (event) => grabBall(event, ball));
  resizeBall(ball, r);
  layer.append(el);
  const count = stacks.reduce((sum, s) => sum + s.balls.length, 0) + flying.length;
  const oldest = count > MOST_BALLS && stacks.find((s) => s !== rolling);
  if (oldest) melt(oldest);
  return ball;
}

// Shows a ball at a point on the screen. The layer scrolls with the page.
function show(ball, x, y) {
  const spin = `rotate(${Math.round(ball.turn)})`;
  if (spin !== ball.spin) ball.snow.setAttribute('transform', spin);
  ball.spin = spin;
  ball.x = x;
  ball.y = y;
  const at = `translate(${(x + window.scrollX - ball.r).toFixed(1)}px, ${(y + window.scrollY - ball.r).toFixed(1)}px)`;
  if (at !== ball.at) ball.el.style.transform = at;
  ball.at = at;
}

/* ---------- Stacks ---------- */

function dress(stack) {
  const n = stack.balls.length;
  stack.balls.forEach((ball, i) => {
    const { dataset, style } = ball.el;
    style.zIndex = i;
    dataset.head = n > 1 && i === n - 1 ? (n > 2 ? 'full' : 'plain') : '';
    dataset.body = n > 1 && i === n - 2 ? 'yes' : '';
    if (dataset.head) ball.turn = 0;
  });
}

function placeStack(stack) {
  const { bank } = stack;
  const p = placeOf(bank);
  stack.x = Math.min(stack.x, p.width - 2);
  const x = p.left + stack.x;
  let y = p.edge - Math.min(depthAt(bank, stack.x) * 0.55, 14);
  // A card scrolled out of its row takes its snowballs with it.
  const row = bank.row?.getBoundingClientRect();
  const hidden = !p.width || (row && (x < row.left || x > row.right || p.edge < row.top - 40 || p.edge > row.bottom));
  let below = 0;
  for (const ball of stack.balls) {
    y -= below ? (below + ball.r) * 0.82 : ball.r * 0.94;
    below = ball.r;
    ball.lean *= 0.86;
    show(ball, x + ball.lean, y);
    ball.el.style.visibility = hidden ? 'hidden' : '';
  }
  const head = stack.balls.length > 1 && stack.balls[stack.balls.length - 1];
  if (head && cursor) {
    const dx = cursor.x - head.x;
    const dy = cursor.y - head.y;
    const far = Math.hypot(dx, dy) || 1;
    const look = Math.min(1, far / 60);
    head.el.style.setProperty('--look-x', `${((dx / far) * look * 11).toFixed(1)}px`);
    head.el.style.setProperty('--look-y', `${((dy / far) * look * 8).toFixed(1)}px`);
    // The carrot points to the side the cursor is on.
    if (Math.abs(dx) > 8) head.el.style.setProperty('--nose', dx < 0 ? -1 : 1);
  }
}

const removeBall = (ball) => ball.el.remove();

function melt(stack) {
  stack.balls.forEach(removeBall);
  stacks = stacks.filter((s) => s !== stack);
  if (rolling === stack) rolling = null;
}

// Everything in the stack falls down into one heap.
function collapse(stack, extra = 0) {
  const area = stack.balls.reduce((sum, b) => sum + areaOf(b.r), extra);
  stack.balls.forEach((b) => throwSnow(b.x, b.y, 0, 9));
  addHeap(stack.bank.snow(), stack.x, area * 0.85, stack.bank.max);
  melt(stack);
  stack.bank.changed();
}

function putDown(bank, x, ball) {
  const stack = { bank, x, balls: [ball], fallsAt: 0 };
  ball.lean = 0;
  stacks.push(stack);
  dress(stack);
  return stack;
}

function letFly(ball, vx, vy) {
  Object.assign(ball.el.dataset, { head: '', body: '' });
  ball.el.style.visibility = '';
  Object.assign(ball, { vx, vy });
  flying.push(ball);
}

/* ---------- Flying ---------- */

// Returns true once the ball has come down (or left the page).
function fly(ball, dt, places) {
  const fromY = ball.y;
  ball.vy += GRAVITY * dt;
  const x = ball.x + ball.vx * dt;
  const y = ball.y + ball.vy * dt;
  ball.turn += ball.vx * dt * 2.2;
  const speed = Math.hypot(ball.vx, ball.vy);

  for (const stack of stacks) {
    if (stack.fallsAt) continue;
    const top = stack.balls[stack.balls.length - 1];
    if (speed > HARD) {
      const hit = stack.balls.find((b) => Math.hypot(x - b.x, y - b.y) < ball.r + b.r);
      if (!hit) continue;
      throwSnow(x, y, ball.vx * 0.2, 14);
      collapse(stack, areaOf(ball.r));
      removeBall(ball);
      return true;
    }
    const dx = x - top.x;
    if (ball.vy > 0 && y < top.y && Math.abs(dx) < top.r * 0.85 && Math.hypot(dx, y - top.y) < (ball.r + top.r) * 0.9) {
      ball.lean = dx;
      stack.balls.push(ball);
      dress(stack);
      throwSnow(x, y + ball.r, 0, 4);
      // One ball too many: it wobbles, then comes down.
      if (stack.balls.length > 3) {
        stack.fallsAt = performance.now() + 550;
        stack.balls.forEach((b) => b.el.classList.add('is-wobbling'));
      }
      return true;
    }
  }

  for (const [bank, p] of places) {
    const local = x - p.left;
    if (ball.vy <= 0 || local < -2 || local > p.width + 2) continue;
    const ground = p.edge - depthAt(bank, local) * 0.55;
    if (y + ball.r < ground || fromY + ball.r > ground + 14) continue;
    if (local < 5 || local > p.width - 5) { // rolls off the corner
      ball.vx = (local < 5 ? -1 : 1) * Math.max(60, Math.abs(ball.vx));
      continue;
    }
    if (speed > HARD) { // splat
      throwSnow(x, ground - 4, ball.vx * 0.15, 22);
      addHeap(bank.snow(), local, areaOf(ball.r) * 0.8, bank.max, 0.4);
      removeBall(ball);
    } else {
      throwSnow(x, ground, ball.vx * 0.2, 5);
      putDown(bank, local, ball);
    }
    bank.changed();
    return true;
  }

  show(ball, x, y);
  // Gone past the screen, or down to the end of the page.
  const pageEnd = y + window.scrollY + ball.r > root().scrollHeight - 2;
  if (pageEnd || y > window.innerHeight + 60 || x < ball.r || x > root().clientWidth - ball.r) {
    if (y < window.innerHeight) throwSnow(x, y, 0, 8);
    removeBall(ball);
    return true;
  }
  return false;
}

function step(now) {
  const dt = Math.min(0.032, (now - last) / 1000);
  last = now;
  if (held) {
    const { ball } = held;
    const tx = clamp(held.x, ball.r, root().clientWidth - ball.r);
    const ty = clamp(held.y - held.lift, ball.r, window.innerHeight - ball.r);
    // It swings a little behind the hand.
    const k = 1 - Math.exp(-dt * 20);
    const x = ball.x + (tx - ball.x) * k;
    const y = ball.y + (ty - ball.y) * k;
    if (dt > 0) {
      ball.vx = ball.vx * 0.6 + ((x - ball.x) / dt) * 0.4;
      ball.vy = ball.vy * 0.6 + ((y - ball.y) / dt) * 0.4;
    }
    ball.turn += (x - ball.x) * 0.8;
    show(ball, x, y);
  }
  if (flying.length) {
    const places = [...banks].map((bank) => [bank, placeOf(bank)]).filter(([, p]) => p.width);
    const now2 = flying;
    flying = [];
    flying = now2.filter((ball) => !fly(ball, dt, places)).concat(flying);
  }
  for (const stack of [...stacks]) {
    if (stack.fallsAt && now > stack.fallsAt) collapse(stack);
    else placeStack(stack);
  }
  raf = held || flying.length || stacks.length ? requestAnimationFrame(step) : 0;
}

function wake() {
  if (raf) return;
  last = performance.now();
  raf = requestAnimationFrame(step);
}

/* ---------- Grabbing ---------- */

const hand = (shape) => {
  if ((root().dataset.snowHand || '') === shape) return;
  if (shape) root().dataset.snowHand = shape;
  else delete root().dataset.snowHand;
};

// The click that ends a grab must not open the card underneath.
function swallowClick() {
  const stop = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener('click', stop, { capture: true, once: true });
  window.addEventListener('pointerup', () => {
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 60);
  }, { once: true });
}

function hold(ball, event) {
  const lift = event.pointerType === 'touch' ? ball.r + LIFT : 0;
  held = { ball, x: event.clientX, y: event.clientY, id: event.pointerId, lift };
  Object.assign(ball, { vx: 0, vy: 0 });
  Object.assign(ball.el.dataset, { head: '', body: '' });
  ball.el.style.zIndex = 99;
  rolling = null;
  gathered = null;
  hand('closed');
  swallowClick();
  wake();
}

function grabBall(event, ball) {
  if (event.button || held) return;
  event.stopPropagation();
  const stack = stacks.find((s) => s.balls.includes(ball));
  if (stack?.fallsAt) return;
  if (stack) {
    const at = stack.balls.indexOf(ball);
    const above = stack.balls.splice(at).slice(1);
    above.forEach((b) => letFly(b, (Math.random() - 0.5) * 120, -60));
    if (stack.balls.length) dress(stack);
    else stacks = stacks.filter((s) => s !== stack);
  }
  flying = flying.filter((b) => b !== ball);
  hold(ball, event);
}

// A fistful of snow around x.
function scoop({ bank, p }, x) {
  const local = x - p.left;
  const area = takeSnow(bank.snow(), local - 30, local + 30, 0.85);
  bank.changed();
  throwSnow(x, p.edge - 6, 0, 5);
  return newBall(clamp(radiusOf(area) * 1.15, bank.button ? 7 : 12, biggestOn(bank)));
}

function onDown(event) {
  before = null;
  if (event.button || held || tapped) return;
  const { clientX: x, clientY: y } = event;
  const strip = strips.get(event.target);
  const spot = strip ? { bank: strip, p: placeOf(strip) } : bankAt(x, y);
  if (!spot || !mayGrab(strip ? beneath(x, y) : event.target, spot, y)) return;
  // A finger may be starting to scroll: wait and see what it does.
  if (event.pointerType === 'touch') {
    tapped = { id: event.pointerId, bank: spot.bank, x, y, at: event.timeStamp, swiping: false };
    return;
  }
  if (spot.bank.button) {
    pressed = { id: event.pointerId, bank: spot.bank, x, y };
    return;
  }
  const ball = scoop(spot, x);
  show(ball, x, y);
  hold(ball, event);
}

// The mouse pressed a button's snow and moves: far enough and it is a grab.
function dragOff(event) {
  if (event.pointerId !== pressed.id) return;
  if (!event.buttons) pressed = null; // let go outside the window
  else if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > DRAG) {
    const { bank, x } = pressed;
    pressed = null;
    if (!banks.has(bank)) return;
    const ball = scoop({ bank, p: placeOf(bank) }, x);
    show(ball, event.clientX, event.clientY);
    hold(ball, event);
  }
}

function onUp(event) {
  pressed = null;
  if (held && event.pointerId === held.id) {
    const { ball } = held;
    held = null;
    hand('');
    const slow = event.type === 'pointercancel' ? 0 : 0.9;
    letFly(ball, clamp(ball.vx * slow, -1600, 1600), clamp(ball.vy * slow, -1300, 1600));
    wake();
    return;
  }
  if (event.pointerId !== tapped?.id) return;
  const tap = tapped;
  tapped = null;
  before = null;
  rolling = null;
  gathered = null;
  if (tap.bank.button) return; // a tap presses the button
  if (tap.swiping || event.type !== 'pointerup' || event.timeStamp - tap.at > 450) return;
  if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 10) return;
  if (!banks.has(tap.bank)) return;
  const spot = { bank: tap.bank, p: placeOf(tap.bank) };
  const ball = scoop(spot, tap.x);
  ball.x = tap.x;
  ball.y = spot.p.edge - ball.r - 14;
  letFly(ball, 0, -230); // hops out of the snow
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 350);
  wake();
}

// Dragging would otherwise select text or pick up the card's link.
const onMouseDown = (event) => { if (held) event.preventDefault(); };
const onDragStart = (event) => { if (held || pressed) event.preventDefault(); };

/* ---------- Rolling: the cursor pushes snow along ---------- */

function roll(stack, a, b) {
  const { bank, balls: [ball] } = stack;
  const p = placeOf(bank);
  const way = Math.sign(b.x - a.x);
  const local = b.x - p.left;
  const away = b.y < p.edge - ball.r * 2 - 14 || b.y > p.edge + 16;
  const behind = (stack.x - local) * way < -ball.r; // turned round or jumped past
  if (away || behind) {
    rolling = null;
    return;
  }
  if (!way) return;
  let to = local + way * ball.r * 0.75;
  if ((to - stack.x) * way <= 0) return; // hasn't caught up with it yet
  // Another ball is in the way.
  for (const other of stacks) {
    if (other === stack || other.bank !== bank) continue;
    const gap = ball.r + other.balls[0].r;
    if ((other.x - stack.x) * way > 0 && (other.x - to) * way < gap) to = other.x - way * gap;
  }
  if ((to - stack.x) * way <= 0) return;

  const full = ball.r >= biggestOn(bank) - 0.1;
  const reach = ball.r * 0.6;
  const area = takeSnow(bank.snow(), stack.x - way * reach * 0.5, to + way * reach, full ? 0.6 : 0.9);
  if (full) addHeap(bank.snow(), to + way * (ball.r + 10), area * 0.55, Math.min(bank.max, 34), 0.6);
  else resizeBall(ball, Math.min(biggestOn(bank), radiusOf(areaOf(ball.r) + area * 0.92)));
  if (area > 14) throwSnow(p.left + to - way * ball.r, p.edge - 5, -way * 40, Math.min(3, area / 40));
  ball.turn += ((to - stack.x) / ball.r) * 57;
  stack.x = to;
  bank.changed();
  if (to < 3 || to > p.width - 3) { // pushed over the end
    dropOff(stack, way);
    rolling = null;
  }
}

function dropOff(stack, way) {
  stacks = stacks.filter((s) => s !== stack);
  stack.balls.forEach((ball) => letFly(ball, way * 130, -40));
}

function push(a, b) {
  const dx = b.x - a.x;
  const way = Math.sign(dx);
  if (!way) return;
  for (const bank of banks) {
    const p = placeOf(bank);
    if (!p.width) continue;
    const local = b.x - p.left;
    if (local < 0 || local > p.width || b.y > p.edge + 10 || a.y > p.edge + 16) continue;
    const deep = Math.max(depthAt(bank, local), 5);
    if (b.y < p.edge - deep - 5) continue;
    if (a.y < p.edge - deep - 60) continue; // just crossing it

    // Up against a ball: push that one on. From above, the hand grabs it.
    const next = stacks.find((s) => s.bank === bank && s.balls.length === 1
      && (s.x - local) * way > -4 && Math.abs(s.x - local) < s.balls[0].r + 8 && b.y > s.balls[0].y);
    if (next) {
      rolling = next;
      gathered = null;
      roll(next, a, b);
      return;
    }
    if (stacks.some((s) => s.bank === bank && Math.abs(s.x - local) < s.balls[0].r + 4)) return;

    if (gathered?.bank !== bank || gathered.way !== way) gathered = { bank, way, area: 0, travel: 0 };
    const from = clamp(a.x - p.left, 0, p.width);
    gathered.travel += Math.abs(local - from);
    const area = takeSnow(bank.snow(), from, local + way * 7, 0.8);
    gathered.area += area;
    bank.changed();
    if (area > 10) throwSnow(b.x, p.edge - 6, clamp(dx * 4, -150, 150), Math.min(5, area / 22));
    // Pushed far enough in one go: it has rolled up into a ball.
    if (gathered.travel > 22 && gathered.area > areaOf(SMALLEST)) {
      const ball = newBall(Math.min(biggestOn(bank), radiusOf(gathered.area)));
      const x = clamp(local + way * ball.r * 0.75, 4, p.width - 4);
      rolling = putDown(bank, x, ball);
      gathered = null;
      wake();
    }
    return;
  }
  gathered = null;
}

function look() {
  queued = false;
  if (!cursor || held) return;
  const a = before || cursor;
  const b = cursor;
  before = b;
  if (b.target?.closest?.(OFF_LIMITS)) {
    rolling = null;
    hand('');
    return;
  }
  // Long jumps are taken in short steps, so no snow is skipped.
  const steps = clamp(Math.ceil(Math.abs(b.x - a.x) / 14), 1, 30);
  let from = a;
  for (let i = 1; i <= steps; i += 1) {
    const to = { x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps };
    if (rolling) roll(rolling, from, to);
    else push(from, to);
    from = to;
  }
  const spot = bankAt(b.x, b.y);
  hand(b.target?.closest?.('.snow-ball') || (spot && mayGrab(b.target, spot, b.y)) ? 'open' : '');
}

// A finger moving sideways along the snow pushes it like the cursor does. It
// need not stay exactly on it: only leaving it by far counts.
function swipe({ pointerId, clientX: x, clientY: y, target }) {
  if (pointerId !== tapped?.id || !banks.has(tapped.bank)) return;
  const line = placeOf(tapped.bank).edge - 2;
  if (!tapped.swiping) {
    const across = Math.abs(x - tapped.x);
    if (across < 6 || across < Math.abs(y - tapped.y)) return;
    tapped.swiping = true;
    before = { x: tapped.x, y: line };
  }
  if (Math.abs(y - line) > 60) {
    before = null;
    rolling = null;
    return;
  }
  cursor = { x, y: line, target };
  if (queued) return;
  queued = true;
  requestAnimationFrame(look);
}

function onMove(event) {
  if (held) {
    if (event.pointerId === held.id) Object.assign(held, { x: event.clientX, y: event.clientY });
    return;
  }
  if (event.pointerType === 'touch') {
    swipe(event);
    return;
  }
  if (pressed) {
    dragOff(event);
    return;
  }
  cursor = { x: event.clientX, y: event.clientY, target: event.target };
  if (queued) return;
  queued = true;
  requestAnimationFrame(look);
}

// Scrolling moves the page under a still cursor: that isn't a push.
const onScroll = () => { before = null; rolling = null; };

const EVENTS = [
  ['pointermove', onMove], ['pointerdown', onDown], ['pointerup', onUp], ['pointercancel', onUp],
  ['scroll', onScroll], ['mousedown', onMouseDown], ['dragstart', onDragStart],
];

/* ---------- The strip that feels fingers (shown on touch screens only) ---------- */

const strips = new WeakMap(); // strip -> its bank

// What a finger would have touched without the strip.
const beneath = (x, y) => document.elementsFromPoint(x, y).find((el) => !strips.has(el));

function addStrip(bank) {
  const strip = document.createElement('div');
  strip.className = 'snow-touch';
  strip.setAttribute('aria-hidden', 'true');
  strips.set(strip, bank);
  // A tap that made no snowball goes to the button or link under the strip.
  strip.addEventListener('click', (event) => {
    const control = beneath(event.clientX, event.clientY)?.closest('a, button, input, textarea, select, label');
    if (!control || control.contains(strip)) return;
    event.preventDefault();
    event.stopPropagation();
    control.focus({ preventScroll: true });
    control.click();
  });
  // Resting a finger on the snow must not open the card's link menu.
  strip.addEventListener('contextmenu', (event) => event.preventDefault());
  bank.canvas.after(strip);
  return strip;
}

/** Lets people play with a bank of snow. Returns a function that stops it. */
export function joinPlay(bank) {
  if (!banks.size) EVENTS.forEach(([name, run]) => window.addEventListener(name, run, { passive: !['mousedown', 'dragstart'].includes(name) }));
  // The scrolling row a card sits in, if any (see placeStack).
  for (let el = bank.box.parentElement; el && el !== document.body; el = el.parentElement) {
    if (/auto|scroll|hidden|clip/.test(getComputedStyle(el).overflowX)) {
      bank.row = el;
      break;
    }
  }
  banks.add(bank);
  const strip = addStrip(bank);
  return () => {
    strip.remove();
    if (tapped?.bank === bank) tapped = null;
    banks.delete(bank);
    stacks.filter((s) => s.bank === bank).forEach(melt);
    if (gathered?.bank === bank) gathered = null;
    if (banks.size) return;
    EVENTS.forEach(([name, run]) => window.removeEventListener(name, run));
    cancelAnimationFrame(raf);
    raf = 0;
    stacks = [];
    flying = [];
    held = null;
    rolling = null;
    tapped = null;
    pressed = null;
    layer?.remove();
    layer = null;
    hand('');
  };
}
