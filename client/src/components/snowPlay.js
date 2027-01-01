// Playing with the snow on the boxes (Christmas and Winter versions):
// - push the snow along with the cursor and it rolls up into a snowball;
// - grab a snowball (or a fistful of snow), carry it, drop it or throw it;
// - put balls beside, between and on top of each other to build walls, towers
//   and pyramids (snowBuild.js); a column of two gets a face, three a snowman;
// - some arrangements turn into something: an igloo, a tree, a castle, a cat,
//   ducks, a worm, a programmer, a handstand (recognise, snowArt.js);
// - too high, too big for the one below, or a hard throw: it falls into a heap.
// - on a button only a drag plays: a plain click or tap still presses it.
// On touch screens a sideways swipe rolls the snow, a tap makes a snowball hop
// out, and a finger drags or throws a ball. Snow is too thin for a finger, so
// each bank gets a taller see-through strip that feels the touches.
//
// A bank of snow is { box, canvas, button, max, sink, edge(), width(), snow(), changed() }:
// max is the deepest it can be, sink how far balls sink into it, edge() how far the box's top edge is below the
// top of the canvas, snow() its depths (snowBank.js), and changed() is called
// after this file has moved some of them.
import { addHeap, columnAt, takeSnow, throwSnow } from './snowBank';
import { SAY, drawBuild } from './snowArt';
import { columnsOf, fits, groupsOf, onGround, recognise, restack, restingOn, restingSpot, tooMuch, touch, touching } from './snowBuild';

const BIGGEST = 23; // Radius of the largest ball, px.
const HANDFUL = 15; // Radius of the largest ball grabbed at once. Larger ones are rolled.
const SMALLEST = 6;
const BIGGEST_ON_BUTTON = 10;
const DRAG = 5; // Moved this far, a press is a drag, px.
const MOST_BALLS = 60;
const QUIET = 450; // A build is looked at once nothing has moved on it for this long, ms.
const GRAVITY = 1500; // px per second²
const LIFT = 30; // A dragged ball floats this far above the finger, which would hide it.
const LOOK_AGAIN = 300; // How often builds are checked for covering a button, ms.
const HARD = 950; // Balls this fast burst, and knock snowmen down (px per second).

// Where snow can't be touched. Not every <header>: pages use it for their top section.
const OFF_LIMITS = '.codesphere-navbar, .codesphere-mobile-menu, [role="dialog"], [aria-modal="true"]';

const banks = new Set();
let resting = []; // balls that lie still: { bank, lx, h, on } (snowBuild.js), build, ex and ey (still rolling there)
// bank, balls, head (the ball with a face), what (recognise in snowBuild.js), fig (its
// picture: { el, dx, say }), says (the bubble over it)
// shared, note, refused, left: see snowShare.js
const builds = new Set();
const ballOf = new WeakMap(); // its element -> the ball
let watcher = null; // snowShare.js: { joined(), changed(bank, lost), tag(build) }
let tag = null; // who made the build under the cursor: { build, el, hideAt }
let flying = [];
let held = null; // { ball, x, y, id, lift }
let rolling = null; // the ball the cursor is pushing
let cursor = null; // { x, y, target }
let before = null; // the cursor at the last look
let gathered = null; // { bank, area, way } snow pushed together, not yet a ball
let pressed = null; // went down on a ball, or on a button's snow, and hasn't moved yet: { id, ball or bank, x, y }
let tapped = null; // a finger on the snow: { id, bank, x, y, at, swiping }
let layer = null;
let raf = 0;
let idle = 0;
let checkedAt = 0; // when builds were last checked for covering a button
let movedAt = 0; // when the cursor last moved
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
  if (!target?.closest || target.closest(OFF_LIMITS) || target.closest('.snow-tag')) return false;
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
  const ball = { el, r, x: 0, y: 0, vx: 0, vy: 0, turn: Math.random() * 360, off: null, foreign: false };
  ballOf.set(el, ball);
  ball.snow = el.querySelector('.sb-snow');
  el.addEventListener('pointerdown', (event) => pressBall(event, ball));
  resizeBall(ball, r);
  layer.append(el);
  if (resting.filter((b) => !b.build?.shared).length + flying.length > MOST_BALLS) {
    const oldest = resting.find((b) => b !== rolling && !b.build?.shared);
    if (oldest) {
      melt(oldest.build ? ballsOn(oldest.bank).filter((b) => b.build === oldest.build) : [oldest]);
      stir(oldest.bank);
    }
  }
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

// Puts a picture or bubble at a point on the screen.
function moveTo(el, x, y) {
  const at = `translate(${(x + window.scrollX).toFixed(1)}px, ${(y + window.scrollY).toFixed(1)}px)`;
  if (el.style.transform !== at) el.style.transform = at;
}

/* ---------- Builds: balls that rest on the snow and on each other ---------- */

const ballsOn = (bank) => resting.filter((b) => b.bank === bank);
const isAlone = (ball) => !ballsOn(ball.bank).some((b) => b !== ball && touching(b, ball));
const tallestOn = (bank) => (bank.button ? 44 : 150);

// Something moved on this bank: look at its builds again once it is quiet.
function stir(bank) {
  bank.stirredAt = performance.now();
  wake();
}

const middleOf = (balls) => (Math.min(...balls.map((b) => b.lx - b.r)) + Math.max(...balls.map((b) => b.lx + b.r))) / 2;

// Back to plain balls.
function undress(build) {
  build.fig?.el.remove();
  build.says?.remove();
  Object.assign(build, { fig: null, says: null, head: null, what: null, look: '' });
  build.balls.filter((b) => b.build === build).forEach((ball) => {
    Object.assign(ball.el.dataset, { head: '', body: '' });
    ball.el.classList.remove('is-hidden');
  });
}

// What the balls of a build turn into: a face on top of a column, or a picture.
function dress(build) {
  const { balls, bank } = build;
  const what = recognise(balls);
  const look = `${what?.kind} ${balls.map((b) => [b.lx, b.h, b.r].map(Math.round)).sort().join(' ')}`;
  if (look === build.look) return;
  undress(build);
  Object.assign(build, { what, look });

  const columns = columnsOf(balls);
  const tall = columns?.filter((c) => c.length > 1) || [];
  if (tall.length === 1 && what?.kind !== 'handstand') {
    const [column] = tall;
    const head = column[column.length - 1];
    head.el.dataset.head = column.length > 2 ? 'full' : 'plain';
    head.turn = 0;
    column[column.length - 2].el.dataset.body = 'yes';
    build.head = head;
  }

  if (!what) return;
  // The worm sets off for the nearest end of the box.
  if (what.kind === 'worm') what.way = middleOf(balls) > placeOf(bank).width / 2 ? 1 : -1;
  const x0 = middleOf(balls);
  const art = drawBuild(what, balls, x0);
  if (!art) return;
  const el = document.createElement('div');
  el.className = `snow-fig is-${what.kind}`;
  el.innerHTML = art.html;
  art.hide.forEach((ball) => ball.el.classList.add('is-hidden'));
  layer.append(el);
  build.fig = { el, dx: x0 - balls[0].lx, say: art.say };
  throwSnow(balls[0].x, balls[0].y, 0, 10);
}

// A click on a build: it says something and jumps a little.
function poke(build) {
  if (!build || !builds.has(build)) return;
  const words = build.fig?.say || (build.head ? SAY : null);
  if (!words) return;
  build.says?.remove();
  const el = document.createElement('div');
  el.className = 'snow-says';
  build.said = ((build.said ?? -1) + 1) % words.length;
  el.textContent = words[build.said];
  layer.append(el);
  build.says = el;
  build.fig?.el.classList.add('is-poked');
  setTimeout(() => {
    el.remove();
    if (build.says === el) build.says = null;
    build.fig?.el.classList.remove('is-poked');
  }, 1900);
  wake();
}

// A small label under a build says who made it.
function showTag(build, stay = 0) {
  if (tag && tag.build !== build) hideTag();
  if (!tag) {
    const data = build && builds.has(build) && watcher?.tag(build);
    if (!data) return;
    const el = document.createElement('div');
    el.className = 'snow-tag';
    el.append(data.text);
    if (data.remove) {
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1; // the layer is hidden from keyboards and screen readers
      button.textContent = 'Remove';
      button.addEventListener('click', () => {
        button.disabled = true;
        data.remove().then(hideTag, () => { button.disabled = false; button.textContent = 'Try again'; });
      });
      el.append(button);
    }
    layer.append(el);
    tag = { build, el };
  }
  tag.hideAt = performance.now() + stay;
  tag.over = !stay;
  wake();
}

function hideTag() {
  tag?.el.remove();
  tag = null;
}

// The worm wriggles to the end of its box and peeks over it.
function crawl(build, dt, p) {
  const { balls, bank, what: { way }, fig } = build;
  if (fig.el.classList.contains('is-peeking') || p.hidden || p.edge < 0 || p.edge > window.innerHeight) return false;
  const head = balls.reduce((a, b) => ((b.lx - a.lx) * way > 0 ? b : a));
  const end = way > 0 ? p.width - 9 : 9;
  if ((end - head.lx) * way <= 0) {
    fig.el.classList.add('is-peeking');
    return false;
  }
  const ahead = (b) => b.build !== build && (b.lx - head.lx) * way > 0 && (b.lx - head.lx) * way < head.r + b.r + 6;
  if (ballsOn(bank).some(ahead)) return false;
  balls.forEach((ball) => { ball.lx += way * 9 * dt; });
  return true;
}

function newBuild(bank, balls) {
  const build = { bank, balls, middle: () => middleOf(build.balls), alive: () => builds.has(build) };
  builds.add(build);
  return build;
}

// Two builds that were saved stay two, even with a ball between them.
function keepApart(balls) {
  const [first, ...others] = new Set(balls.map((b) => b.build).filter((b) => b?.shared && builds.has(b)));
  if (!others.length) return [balls];
  return [balls.filter((b) => !others.includes(b.build)), ...others.map((o) => balls.filter((b) => b.build === o))].filter((g) => g.length || first);
}

function forget(build) {
  build.balls = build.balls.filter((b) => b.build === build);
  undress(build);
  builds.delete(build);
}

// The balls on a bank that touch each other are one build.
function findBuilds(bank) {
  const before = [...builds].filter((b) => b.bank === bank);
  const taken = new Set();
  for (const balls of groupsOf(ballsOn(bank)).flatMap(keepApart)) {
    const known = balls.map((b) => b.build).filter((b) => b && builds.has(b) && !taken.has(b));
    const build = known.find((b) => b.shared) || known[0] || newBuild(bank, balls);
    taken.add(build);
    if (build.balls.some((b) => !balls.includes(b))) undress(build);
    build.balls = balls;
    balls.forEach((ball) => { ball.build = build; });
    dress(build);
  }
  const lost = before.filter((b) => !taken.has(b));
  lost.forEach(forget);
  watcher?.changed(bank, lost);
}

// Where a bank's ground is on the screen, and whether it can be seen.
function groundOf(bank) {
  const p = placeOf(bank);
  // A card scrolled out of its row takes its snowballs with it.
  const row = bank.row?.getBoundingClientRect();
  p.ground = p.edge - (bank.sink ?? 4);
  p.row = row;
  p.hidden = !p.width || (row && (p.edge < row.top - 40 || p.edge > row.bottom));
  return p;
}

/* ---------- Builds keep clear of buttons and links ---------- */

const floats = new WeakMap(); // control -> does it float above the snow (navbar, pop-ups)?
function isFloating(el) {
  if (!floats.has(el)) {
    let at = el;
    while (at && at !== document.body && !/fixed|sticky/.test(getComputedStyle(at).position)) at = at.parentElement;
    floats.set(el, Boolean(at) && at !== document.body);
  }
  return floats.get(el);
}

// The buttons and links near a stretch of the screen. Not whole cards that are links.
function controlsNear(left, right, top, bottom) {
  const found = [];
  for (const el of document.querySelectorAll('a[href], button, input, select, textarea')) {
    const r = el.getBoundingClientRect();
    if (!r.width || r.height > 90 || r.right < left || r.left > right || r.bottom < top || r.top > bottom) continue;
    if (!el.closest('.snow-play') && !isFloating(el)) found.push({ el, r });
  }
  return found;
}

// Do balls lying like this cover a button or link? The top ones may wear a hat.
const covers = (bank, balls, p, controls) => controls.some(({ el, r }) => !el.contains(bank.box) && balls.some((b) => {
  const x = p.left + b.lx;
  const y = p.ground - b.h;
  return x + b.r + 4 > r.left && x - b.r - 4 < r.right && y + b.r * 0.8 > r.top && y - b.r * 1.7 < r.bottom;
}));

// Someone else's build steps aside while it is over a button, as when a row of cards is swiped.
function keepClear(places) {
  for (const build of builds) {
    const { bank, balls, shared, fig } = build;
    const p = places.get(bank);
    if (!p || !balls.length) continue;
    const aside = Boolean(shared && !shared.mine)
      && covers(bank, balls, p, controlsNear(p.left, p.left + p.width, p.ground - tallestOn(bank) - 30, p.ground));
    balls.forEach((ball) => ball.el.classList.toggle('is-aside', aside));
    fig?.el.classList.toggle('is-aside', aside);
  }
}

function placeBall(ball, p) {
  // It rolls from where it came down to where it lies.
  ball.ex *= 0.8;
  ball.ey *= 0.8;
  if (Math.abs(ball.ex) + Math.abs(ball.ey) < 0.3) { ball.ex = 0; ball.ey = 0; }
  const x = p.left + ball.lx;
  show(ball, x + ball.ex, p.ground - ball.h + ball.ey);
  const hidden = p.hidden || (p.row && (x < p.row.left || x > p.row.right)) || ball.lx > p.width ? 'hidden' : '';
  if (ball.el.style.visibility !== hidden) ball.el.style.visibility = hidden;
}

// The face turns to the cursor.
function lookAround(x, y, el) {
  if (!cursor) return;
  const dx = cursor.x - x;
  const dy = cursor.y - y;
  const far = Math.hypot(dx, dy) || 1;
  const look = Math.min(1, far / 60);
  el.style.setProperty('--look-x', `${((dx / far) * look * 11).toFixed(1)}px`);
  el.style.setProperty('--look-y', `${((dy / far) * look * 8).toFixed(1)}px`);
  el.style.setProperty('--turn', `${((dx / far) * look * 16).toFixed(1)}deg`);
  // The carrot points to the side the cursor is on.
  if (Math.abs(dx) > 8) el.style.setProperty('--nose', dx < 0 ? -1 : 1);
}

function takeAway(balls) {
  new Set(balls.map((b) => b.build)).forEach((build) => { if (build && builds.has(build)) undress(build); });
  resting = resting.filter((b) => !balls.includes(b));
  if (balls.includes(rolling)) rolling = null;
}

function melt(balls) {
  takeAway(balls);
  balls.forEach((ball) => ball.el.remove());
}

// Everything that touches this ball falls down into one heap.
function collapse(ball, extra = 0) {
  const { bank, lx } = ball;
  const balls = groupsOf(ballsOn(bank)).find((g) => g.includes(ball)) || [ball];
  const area = balls.reduce((sum, b) => sum + areaOf(b.r), extra);
  balls.forEach((b) => throwSnow(b.x, b.y, 0, 9));
  addHeap(bank.snow(), lx, area * 0.85, bank.max);
  melt(balls);
  bank.changed();
  stir(bank);
}

function putDown(bank, ball, spot, from = null) {
  Object.assign(ball, spot, { bank, build: null, off: null, fallsAt: 0, ex: 0, ey: 0 });
  if (from) Object.assign(ball, { ex: from.lx - spot.lx, ey: spot.h - from.h });
  ball.el.style.zIndex = Math.round(ball.h);
  resting.push(ball);
  stir(bank);
  // Too much: it wobbles, then comes down.
  if (tooMuch(ball, tallestOn(bank))) {
    ball.fallsAt = performance.now() + 550;
    groupsOf(ballsOn(bank)).find((g) => g.includes(ball)).forEach((b) => b.el.classList.add('is-wobbling'));
  }
}

// A big ball that lands on a button loses some of its snow.
function fitTo(bank, ball) {
  if (ball.r > biggestOn(bank)) resizeBall(ball, biggestOn(bank));
}

function letFly(ball, vx, vy) {
  Object.assign(ball.el.dataset, { head: '', body: '' });
  ball.el.classList.remove('is-wobbling', 'is-aside');
  ball.el.style.visibility = '';
  Object.assign(ball, { vx, vy });
  flying.push(ball);
}

// Takes one ball out of a build. What rested on it comes down.
function pullOut(ball) {
  const above = restingOn(ballsOn(ball.bank), ball);
  takeAway(above);
  above.slice(1).forEach((b) => letFly(b, (Math.random() - 0.5) * 120, -60));
  stir(ball.bank);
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

  const hit = resting.find((b) => !b.fallsAt && Math.hypot(x - b.x, y - b.y) < touch(b, ball));
  if (hit && speed > HARD) {
    throwSnow(x, y, ball.vx * 0.2, 14);
    collapse(hit, areaOf(ball.r));
    ball.el.remove();
    return true;
  }
  if (hit && ball.vy > 0 && places.has(hit.bank)) {
    const p = places.get(hit.bank);
    fitTo(hit.bank, ball);
    const from = { lx: x - p.left, h: p.ground - y };
    const spot = restingSpot(ballsOn(hit.bank), ball.r, from.lx, from.h, p.width);
    if (spot) {
      putDown(hit.bank, ball, spot, from);
      throwSnow(x, y + ball.r, 0, 4);
      return true;
    }
  }

  for (const [bank, p] of places) {
    const local = x - p.left;
    if (ball.vy <= 0 || local < -2 || local > p.width + 2) continue;
    const ground = p.ground;
    if (y + ball.r < ground || fromY + ball.r > ground + 14) continue;
    if (local < 5 || local > p.width - 5) { // rolls off the corner
      ball.vx = (local < 5 ? -1 : 1) * Math.max(60, Math.abs(ball.vx));
      continue;
    }
    if (speed > HARD) { // splat
      throwSnow(x, ground - 4, ball.vx * 0.15, 22);
      addHeap(bank.snow(), local, areaOf(ball.r) * 0.8, bank.max, 0.4);
      ball.el.remove();
    } else {
      fitTo(bank, ball);
      const from = { lx: local, h: p.ground - y };
      const spot = restingSpot(ballsOn(bank), ball.r, local, onGround(ball.r), p.width);
      if (!spot) continue;
      throwSnow(x, ground, ball.vx * 0.2, 5);
      putDown(bank, ball, spot, from);
    }
    bank.changed();
    return true;
  }

  show(ball, x, y);
  // Gone past the screen, or down to the end of the page.
  const pageEnd = y + window.scrollY + ball.r > root().scrollHeight - 2;
  if (pageEnd || y > window.innerHeight + 60 || x < ball.r || x > root().clientWidth - ball.r) {
    if (y < window.innerHeight) throwSnow(x, y, 0, 8);
    ball.el.remove();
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
    const places = new Map([...banks].map((bank) => [bank, groundOf(bank)]).filter(([, p]) => p.width));
    const now2 = flying;
    flying = [];
    flying = now2.filter((ball) => !fly(ball, dt, places)).concat(flying);
  }
  resting.filter((b) => b.fallsAt && now > b.fallsAt).forEach((b) => { if (resting.includes(b)) collapse(b); });
  for (const bank of banks) {
    if (bank.stirredAt && now - bank.stirredAt > QUIET) {
      bank.stirredAt = 0;
      findBuilds(bank);
    }
  }
  const places = new Map();
  for (const ball of resting) {
    if (!places.has(ball.bank)) places.set(ball.bank, groundOf(ball.bank));
    placeBall(ball, places.get(ball.bank));
  }
  if (tag && (!builds.has(tag.build) || held || (!tag.over && now > tag.hideAt))) hideTag();
  if (tag) {
    const p = places.get(tag.build.bank);
    if (p) moveTo(tag.el, clamp(p.left + middleOf(tag.build.balls), 120, Math.max(120, root().clientWidth - 120)), p.ground + 9);
  }
  if (now - checkedAt > LOOK_AGAIN) {
    checkedAt = now;
    keepClear(places);
  }
  let crawling = false;
  for (const build of builds) {
    const { head, fig, says, balls, bank } = build;
    const p = places.get(bank);
    if (!p || !balls.length) continue;
    if (build.what?.kind === 'worm' && fig) crawling = crawl(build, dt, p) || crawling;
    if (head) lookAround(head.x, head.y, head.el);
    if (!fig && !says) continue;
    const x = p.left + balls[0].lx + (fig?.dx || 0);
    const visible = balls[0].el.style.visibility;
    if (fig) {
      moveTo(fig.el, x, p.ground);
      fig.el.style.visibility = visible;
      lookAround(x, p.ground - 20, fig.el);
    }
    if (says) moveTo(says, x, Math.min(...balls.map((b) => p.ground - b.h - b.r)) - 12);
  }
  raf = 0;
  if (held || flying.length || crawling || now - movedAt < 600 || [...banks].some((b) => b.stirredAt)) raf = requestAnimationFrame(step);
  // Nothing moves: only follow the boxes now and then, as when one lifts on hover.
  else if (resting.length) idle = setTimeout(wake, 150);
}

function wake() {
  clearTimeout(idle);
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
  ball.foreign = false;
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

// A click pokes the build, a drag takes the ball.
function pressBall(event, ball) {
  if (event.button || held || pressed || ball.fallsAt) return;
  event.stopPropagation();
  pressed = { id: event.pointerId, ball, x: event.clientX, y: event.clientY };
}

function grabBall(event, ball) {
  if (ball.fallsAt) return;
  if (resting.includes(ball)) pullOut(ball);
  flying = flying.filter((b) => b !== ball);
  hold(ball, event);
}

// A fistful of snow around x.
function scoop({ bank, p }, x) {
  const local = x - p.left;
  const area = takeSnow(bank.snow(), local - 30, local + 30, 0.85);
  bank.changed();
  throwSnow(x, p.edge - 6, 0, 5);
  return newBall(clamp(radiusOf(area) * 1.15, bank.button ? 7 : 12, Math.min(HANDFUL, biggestOn(bank))));
}

function onDown(event) {
  before = null;
  if (event.button || held || tapped || pressed) return;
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

// A press moves: far enough and it is a grab.
function dragOff(event) {
  if (event.pointerId !== pressed.id) return;
  if (!event.buttons) pressed = null; // let go outside the window
  else if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > DRAG) {
    const { bank, x } = pressed;
    let { ball } = pressed;
    pressed = null;
    if (ball) {
      if (ball.el.isConnected) grabBall(event, ball);
      return;
    }
    if (!banks.has(bank)) return;
    ball = scoop({ bank, p: placeOf(bank) }, x);
    show(ball, event.clientX, event.clientY);
    hold(ball, event);
  }
}

function onUp(event) {
  if (event.type === 'pointerup' && event.pointerId === pressed?.id && pressed.ball?.build) {
    poke(pressed.ball.build);
    if (event.pointerType === 'touch') showTag(pressed.ball.build, 4000);
  }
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

function roll(ball, a, b) {
  const { bank } = ball;
  const p = placeOf(bank);
  const way = Math.sign(b.x - a.x);
  const local = b.x - p.left;
  const away = b.y < p.edge - ball.r * 2 - 14 || b.y > p.edge + 16;
  const behind = (ball.lx - local) * way < -ball.r; // turned round or jumped past
  if (away || behind) {
    rolling = null;
    return;
  }
  if (!way) return;
  let to = local + way * ball.r * 0.75;
  if ((to - ball.lx) * way <= 0) return; // hasn't caught up with it yet
  // Up against another ball it stops, and the two are a build.
  for (const other of ballsOn(bank)) {
    if (other === ball || other.on.length) continue;
    const gap = Math.sqrt(Math.max(0, touch(ball, other) ** 2 - (other.h - ball.h) ** 2));
    if ((other.lx - ball.lx) * way > 0 && (other.lx - to) * way < gap) {
      to = other.lx - way * gap;
      rolling = null;
    }
  }
  stir(bank);
  if ((to - ball.lx) * way <= 0) return;

  const full = ball.r >= biggestOn(bank) - 0.1;
  const reach = ball.r * 0.6;
  const area = takeSnow(bank.snow(), ball.lx - way * reach * 0.5, to + way * reach, full ? 0.6 : 0.9);
  if (full) addHeap(bank.snow(), to + way * (ball.r + 10), area * 0.55, Math.min(bank.max, 34), 0.6);
  else if (rolling) resizeBall(ball, Math.min(biggestOn(bank), radiusOf(areaOf(ball.r) + area * 0.92)));
  if (area > 14) throwSnow(p.left + to - way * ball.r, p.edge - 5, -way * 40, Math.min(3, area / 40));
  ball.turn += ((to - ball.lx) / ball.r) * 57;
  ball.lx = to;
  ball.h = onGround(ball.r);
  bank.changed();
  if (to < 3 || to > p.width - 3) { // pushed over the end
    takeAway([ball]);
    letFly(ball, way * 130, -40);
  }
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
    const near = ballsOn(bank).filter((ball) => Math.abs(ball.lx - local) < ball.r + 8);
    const next = near.find((ball) => (ball.lx - local) * way > -4 && b.y > ball.y && isAlone(ball));
    if (next) {
      rolling = next;
      gathered = null;
      roll(next, a, b);
      return;
    }
    // A build stays where it is.
    if (near.length) return;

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
      const lx = clamp(local + way * ball.r * 0.75, 4, p.width - 4);
      const spot = { lx, h: onGround(ball.r), on: [] };
      putDown(bank, ball, ballsOn(bank).some((other) => touching(other, { ...ball, ...spot })) ? restingSpot(ballsOn(bank), ball.r, lx, spot.h, p.width) || spot : spot);
      rolling = isAlone(ball) ? ball : null;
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
  const ball = ballOf.get(b.target?.closest?.('.snow-ball'));
  if (ball?.build) showTag(ball.build);
  else if (tag?.over && !b.target?.closest?.('.snow-tag')) Object.assign(tag, { over: false, hideAt: performance.now() + 500 });
  const spot = bankAt(b.x, b.y);
  hand(ball || (spot && mayGrab(b.target, spot, b.y)) ? 'open' : '');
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
  movedAt = performance.now();
  if (resting.length) wake();
  if (held) {
    if (event.pointerId === held.id) Object.assign(held, { x: event.clientX, y: event.clientY });
    return;
  }
  if (pressed) {
    dragOff(event);
    return;
  }
  if (event.pointerType === 'touch') {
    swipe(event);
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

/* ---------- For snowShare.js ---------- */

export const playBanks = () => banks;
export const isPlaying = () => Boolean(held || flying.length);
export const watchPlay = (next) => { watcher = next; };

/** Takes a build off the screen without a trace. Nobody knocked it down. */
export function dropBuild(build) {
  build.left = true;
  melt(resting.filter((b) => b.build === build));
  forget(build);
}

function leave(bank) {
  builds.forEach((b) => { if (b.bank === bank) dropBuild(b); });
  melt(ballsOn(bank));
  bank.stirredAt = 0;
}

/** Clears all balls and builds, when another page opens. */
export function clearPlay() {
  banks.forEach(leave);
  flying.forEach((ball) => ball.el.remove());
  flying = [];
  hideTag();
}

/** Puts a saved build on a bank, if there is room for it. */
export function showBuild(bank, { id, rev, mine, name, at, balls: saved }) {
  const width = bank.width();
  const there = ballsOn(bank);
  const lay = (shift) => saved.map(({ x, h, r }) => ({ lx: at * width + shift + x, h, r }));
  const half = Math.max(...saved.map((b) => Math.abs(b.x) + b.r));
  // On a narrower screen, or where something else stands: as near as it fits.
  const shifts = Array.from({ length: Math.ceil(width / 8) }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 16);
  const free = half * 2 > width + 40 ? [] : shifts.filter((s) => fits(lay(s), there, width));
  if (!free.length) return;
  // Best where it covers no button or link.
  const p = groundOf(bank);
  const controls = controlsNear(p.left, p.left + p.width, p.ground - tallestOn(bank) - 30, p.ground);
  const shift = free.find((s) => !covers(bank, lay(s), p, controls)) ?? free[0];
  const balls = lay(shift).map((spot, i) => Object.assign(newBall(spot.r), spot, { bank, off: saved[i].x, foreign: !mine, fallsAt: 0, ex: 0, ey: 0 }));
  restack(balls).forEach((ball) => { ball.el.style.zIndex = Math.round(ball.h); });
  resting.push(...balls);
  const build = newBuild(bank, balls);
  build.shared = { id, rev, mine, name, size: balls.length };
  balls.forEach((ball) => { ball.build = build; });
  dress(build);
  checkedAt = 0;
  wake();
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
  bank.builds = () => [...builds].filter((b) => b.bank === bank);
  banks.add(bank);
  const strip = addStrip(bank);
  watcher?.joined();
  return () => {
    strip.remove();
    if (tapped?.bank === bank) tapped = null;
    banks.delete(bank);
    leave(bank);
    if (gathered?.bank === bank) gathered = null;
    if (banks.size) return;
    EVENTS.forEach(([name, run]) => window.removeEventListener(name, run));
    cancelAnimationFrame(raf);
    raf = 0;
    clearTimeout(idle);
    resting = [];
    builds.clear();
    tag = null;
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
