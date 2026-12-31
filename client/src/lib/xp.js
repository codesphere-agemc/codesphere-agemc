// The daily XP limit (server/utils/xpLimit.js): the first 250 XP of a day count in
// full, extra XP counts for less. An answer comes back with `gain`, what it really
// added: { earned, xp, day: { earned, counted, limit } }, or null. removed: true means
// an admin removed that section's XP for the day.

export const DAILY_LIMIT = 250;
export const DAILY_MOST = 283; // the most one day can count for
export const SLOWDOWN = 0.03;

/** How much of a day's XP counts. Keep in sync with countedXp in server/utils/xpLimit.js. */
export function countedXp(earned) {
  if (!(earned > DAILY_LIMIT)) return Math.max(0, earned || 0);
  const extra = earned - DAILY_LIMIT;
  return Math.round(DAILY_LIMIT + extra / (1 + SLOWDOWN * extra));
}

export const REMOVED_NOTE = 'An admin removed this section’s XP for this day because answers came in too fast. If that’s a mistake, contact the CodeSphere team.';

/** The XP to show for an answer worth `xp`. */
export const addedXp = (xp, gain) => (gain ? gain.xp : xp);

/** Whether an answer counted for less than it was worth. */
export const isLimited = (gain) => Boolean(gain && gain.xp < gain.earned);

/** Why it counted for less, or ''. */
export function limitNote(gain) {
  if (gain?.removed) return REMOVED_NOTE;
  return isLimited(gain) ? `You’re past today’s ${gain.day.limit} XP, so ${gain.earned} XP counted as ${gain.xp}.` : '';
}
