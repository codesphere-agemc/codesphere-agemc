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
      add(b.lx - side, ground, [], SNAP);
      add(b.lx + side, ground, [], SNAP);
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
