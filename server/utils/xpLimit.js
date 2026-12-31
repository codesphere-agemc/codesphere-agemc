// The daily XP limit. The first DAILY_LIMIT XP of a day count in full; after
// that each extra XP counts for less, so nobody can win the board in one day.
//
//   extra   = earned - DAILY_LIMIT
//   counted = DAILY_LIMIT + extra / (1 + SLOWDOWN * extra)
//
// However much is earned, a day never counts for more than
// DAILY_LIMIT + 1 / SLOWDOWN (283 XP). GitHub XP doesn't go through this, and
// a birthday's triple XP is worked out from the counted XP.
//
// Changing these two numbers changes past days too, because totals are always
// worked out from the records.
const DAILY_LIMIT = 250;
const SLOWDOWN = 0.03;

/** How much of a day's XP counts, as a whole number. */
function countedXp(earned) {
  if (!(earned > DAILY_LIMIT)) return Math.max(0, earned || 0);
  const extra = earned - DAILY_LIMIT;
  return Math.round(DAILY_LIMIT + extra / (1 + SLOWDOWN * extra));
}

/**
 * One day's XP by section, after the limit: each section keeps its share of the
 * day, in whole numbers that add up exactly to the day's counted XP.
 */
function countedSections(sections) {
  const entries = Object.entries(sections);
  const earned = entries.reduce((sum, [, xp]) => sum + xp, 0);
  if (earned <= DAILY_LIMIT) return { ...sections };
  const counted = countedXp(earned);
  const rows = entries.map(([key, xp]) => {
    const exact = (xp * counted) / earned;
    return { key, xp: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = counted - rows.reduce((sum, row) => sum + row.xp, 0);
  [...rows].sort((a, b) => b.rest - a.rest).forEach((row) => {
    if (left > 0) { row.xp += 1; left -= 1; }
  });
  return Object.fromEntries(rows.map((row) => [row.key, row.xp]));
}

module.exports = { DAILY_LIMIT, SLOWDOWN, countedXp, countedSections };
