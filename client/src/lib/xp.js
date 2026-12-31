// The daily XP limit (server/utils/xpLimit.js): the first 250 XP of a day count in
// full, extra XP counts for less. An answer comes back with `gain`, what it really
// added: { earned, xp, day: { earned, counted, limit } }, or null.

export const DAILY_LIMIT = 250;
export const DAILY_MOST = 283; // the most one day can count for

/** The XP to show for an answer worth `xp`. */
export const addedXp = (xp, gain) => (gain ? gain.xp : xp);

/** Whether the daily limit made an answer count for less. */
export const isLimited = (gain) => Boolean(gain && gain.xp < gain.earned);

/** Why it counted for less, or ''. */
export const limitNote = (gain) => (isLimited(gain)
  ? `You’re past today’s ${gain.day.limit} XP, so ${gain.earned} XP counted as ${gain.xp}.`
  : '');
