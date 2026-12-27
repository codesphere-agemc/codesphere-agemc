// The geometry of building with snowballs (snowPlay.js): where a ball comes to
// rest, and which balls make one build. No DOM in here.
// A resting ball is { r, lx, h, on }: lx is along the bank, h its centre above
// the ground, and on the balls it lies on (none: the ground).

const PACK = 0.9; // Balls press into each other a little.
const SNAP = 10; // A ball this close to another one rolls up against it, px.
const REACH = 70; // Further than this a ball doesn't roll to find its place, px.
const EDGE = 5; // Closer to the end than this, it falls off.

export const touch = (a, b) => (a.r + b.r) * PACK;
export const onGround = (r) => r * 0.94;
const apart = (a, b) => Math.hypot(a.lx - b.lx, a.h - b.h);
const free = (balls, spot) => balls.every((b) => apart(b, spot) > touch(b, spot) * 0.96);

/** Where a ball of radius r that comes down at (lx, h) ends up, or null: nowhere near. */
export function restingSpot(balls, r, lx, h, width) {
  const spots = [];
  const add = (x, y, on, bonus = 0) => spots.push({ r, lx: x, h: y, on, score: Math.abs(x - lx) + Math.max(0, y - h - r) * 2 - bonus });
  const ground = onGround(r);
  add(lx, ground, []);
  for (const b of balls) {
    const d = touch(b, { r });
    // Beside it, on the ground.
    const up = b.h - ground;
    if (Math.abs(up) < d) {
      const side = Math.sqrt(d * d - up * up);
      const pull = h > b.h && Math.abs(b.lx - lx) < d * 0.45 ? 0 : SNAP; // not one that comes down on top of it
      add(b.lx - side, ground, [], pull);
      add(b.lx + side, ground, [], pull);
    }
    add(b.lx, b.h + d, [b]); // on top of it
    // In the dip between it and another one.
    for (const c of balls) {
      const wide = c.lx - b.lx;
      const e = touch(c, { r });
      const gap = apart(b, c);
      if (wide <= 0 || gap >= d + e || gap < 1) continue;
      const along = (d * d - e * e + gap * gap) / (2 * gap);
      const high = Math.sqrt(Math.max(0, d * d - along * along));
      const x = b.lx + (along * wide - high * (c.h - b.h)) / gap;
      const y = b.h + (along * (c.h - b.h) + high * wide) / gap;
      if (x > b.lx && x < c.lx && y > ground) add(x, y, [b, c]);
    }
  }
  const good = spots.filter((s) => s.lx > EDGE && s.lx < width - EDGE && s.score < REACH && free(balls, s));
  if (!good.length) return null;
  const { lx: x, h: y, on } = good.reduce((best, s) => (s.score < best.score ? s : best));
  return { lx: x, h: y, on };
}

/** The ball and everything that rests on it, directly or not. */
export function restingOn(balls, ball) {
  const all = [ball];
  for (const under of all) for (const b of balls) if (b.on.includes(under) && !all.includes(b)) all.push(b);
  return all;
}

export const touching = (a, b) => apart(a, b) < touch(a, b) * 1.06;

/** Splits balls into the builds they make, largest first. joined: may these two be one build? */
export function groupsOf(balls, joined = () => true) {
  const left = new Set(balls);
  const groups = [];
  for (const first of balls) {
    if (!left.delete(first)) continue;
    const group = [first];
    for (const a of group) {
      for (const b of left) {
        if (!touching(a, b) || !joined(a, b)) continue;
        left.delete(b);
        group.push(b);
      }
    }
    groups.push(group);
  }
  return groups.sort((a, b) => b.length - a.length);
}

/** A build in columns from left to right, each from the bottom up. null: some balls lie in a dip. */
export function columnsOf(balls) {
  if (balls.some((b) => b.on.length > 1)) return null;
  return balls.filter((b) => !b.on.length).sort((a, b) => a.lx - b.lx).map((bottom) => {
    const column = [bottom];
    for (const under of column) {
      const next = balls.find((b) => b.on[0] === under);
      if (next) column.push(next);
    }
    return column;
  });
}

/** Will it fall? Too high, or a big ball on a much smaller one. */
export const tooMuch = (ball, tallest) => ball.h + ball.r > tallest || (ball.on.length === 1 && ball.r > ball.on[0].r * 2.2);

/* ---------- What a build is ---------- */

const SMALL = 0.74; // A ball counts as small next to one that is this much larger.

/**
 * The special thing a build is, or null for a plain one:
 * { kind, way, main } with way: 1 when it faces right, -1 left, and main: the
 * ball that matters most (a cat's body, the worm's head, the laptop).
 * Only whole builds count, so the largest match always wins.
 */
export function recognise(balls) {
  const n = balls.length;
  const row = balls.filter((b) => !b.on.length).sort((a, b) => a.lx - b.lx);
  const ends = [row[0], row[row.length - 1]];

  const columns = columnsOf(balls);
  if (!columns) {
    // Balls of different sizes pile up unevenly, so only the layers count.
    const upper = balls.filter((b) => b.on.length);
    const highest = upper.reduce((a, b) => (b.h > a.h ? b : a));
    const onUpper = highest.on.some((u) => upper.includes(u));
    if (row.length !== 3) return null;
    if (n === 5 && !(onUpper && highest.on.length === 1)) return { kind: 'igloo', way: 1, main: row[1] };
    if (n === 6 && onUpper) return { kind: 'tree', way: 1, main: row[1] };
    return null;
  }

  const high = columns.map((c) => c.length);
  if (columns.length === 1 && n === 3) {
    const [low, middle, top] = columns[0];
    if (middle.r > low.r * 1.12 && top.r > middle.r * 1.12) return { kind: 'handstand', way: 1, main: low };
    return { kind: 'snowman', way: 1, main: top };
  }
  if (columns.length === 2 && n === 4 && Math.max(...high) === 3) {
    const [laptop] = columns[high.indexOf(1)];
    return { kind: 'programmer', way: high[0] === 1 ? -1 : 1, main: laptop };
  }
  if (columns.length >= 3) {
    const between = high.slice(1, -1);
    if (Math.min(high[0], high[high.length - 1]) > Math.max(1, ...between)) return { kind: 'castle', way: 1, main: row[1] };
  }
  if (high.some((h) => h > 1)) return null;

  const big = ends[0].r >= ends[1].r ? ends[0] : ends[1];
  const others = row.filter((b) => b !== big);
  if ((n === 2 || n === 4) && others.every((b) => b.r <= big.r * SMALL)) {
    // The cat's head is the small one. Mother duck swims ahead of her ducklings.
    const right = big === ends[1];
    return n === 2 ? { kind: 'cat', way: right ? -1 : 1, main: big } : { kind: 'ducks', way: right ? 1 : -1, main: big };
  }
  const sizes = row.map((b) => b.r);
  if (n === 5 && Math.min(...sizes) >= Math.max(...sizes) * 0.7) return { kind: 'worm', way: 1, main: ends[1] };
  return null;
}

/** For a build that was saved: finds out again which ball lies on which. */
export function restack(balls) {
  for (const ball of balls) {
    ball.on = [];
    if (Math.abs(ball.h - onGround(ball.r)) < 1.5) continue;
    const under = balls.filter((b) => b.h < ball.h - 1 && touching(b, ball)).sort((a, b) => apart(a, ball) - apart(b, ball));
    const straight = under.find((b) => Math.abs(b.lx - ball.lx) < 2);
    const left = under.find((b) => b.lx < ball.lx);
    const right = under.find((b) => b.lx > ball.lx);
    if (straight) ball.on = [straight];
    else ball.on = left && right ? [left, right] : under.slice(0, 1);
  }
  return balls;
}

/** Can these balls lie here, next to the ones that are there already? */
export const fits = (balls, others, width) => balls.every((b) => b.lx > EDGE && b.lx < width - EDGE && free(others, b));
