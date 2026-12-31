// Shared rules for dates, streaks and XP (Debugging Arena, coding
// challenges and the leaderboard).

const { CHALLENGES } = require('../data/codingChallenges');

// The day rolls over at midnight India time.
const TIME_ZONE = 'Asia/Kolkata';
const UTC_OFFSET = '+05:30';

// XP for fixing the daily bug, by difficulty.
const BUG_XP = { Beginner: 10, Easy: 15, Medium: 20, Hard: 30 };
// Bonus per streak day for the daily bug, capped.
const STREAK_BONUS_PER_DAY = 2;
const STREAK_BONUS_CAP = 20;
const FREEZER_MILESTONES = [11, 50, 100, 175, 250, 365];

function highestFreezerMilestone(streak) {
  let reached = 0;
  for (const m of FREEZER_MILESTONES) {
    if (streak >= m) reached = m;
  }
  if (streak >= 500) {
    reached = Math.max(reached, Math.floor(streak / 100) * 100);
  }
  return reached;
}

const challengeXpById = new Map(CHALLENGES.map((c) => [c.id, c.xp]));

function dateInIndia(date = new Date()) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date);
}

function shiftDate(dateString, days) {
  const date = new Date(`${dateString}T12:00:00${UTC_OFFSET}`);
  date.setUTCDate(date.getUTCDate() + days);
  return dateInIndia(date);
}

/** The moment a day (YYYY-MM-DD) starts in India. */
const midnight = (day) => new Date(`${day}T00:00:00${UTC_OFFSET}`);

function nextUnlockAt(today) {
  return midnight(shiftDate(today, 1)).toISOString();
}

// XP for one correctly fixed daily bug, given the streak it brings you to.
function bugXp(level, streak) {
  const base = BUG_XP[level] || BUG_XP.Beginner;
  return base + Math.min(streak * STREAK_BONUS_PER_DAY, STREAK_BONUS_CAP);
}

// A streak counts while the last active day is today or yesterday, or 2 days ago
// when the student has a streak freezer to cover the missed day (which adds +1
// for the frozen day). Also accounts for a recent uncredited freezer day.
function hasUncreditedRecentFreeze(progress, today, completedDates) {
  const used = progress?.lastFreezerUsedDate;
  if (!used || (progress?.streak || 0) <= 0) return false;
  const yesterday = shiftDate(today, -1);
  const twoDaysAgo = shiftDate(today, -2);
  if (used !== yesterday && used !== twoDaysAgo) return false;
  if ((progress.creditedFrozenDates || []).includes(used)) return false;
  if (completedDates && completedDates.includes(used)) return false;
  return true;
}

function recordFrozenDay(progress, day) {
  const frozen = new Set(progress.frozenDates || []);
  frozen.add(day);
  progress.frozenDates = [...frozen];
  const credited = new Set(progress.creditedFrozenDates || []);
  credited.add(day);
  progress.creditedFrozenDates = [...credited];
}

function liveStreak(debugProgress, today = dateInIndia()) {
  if (!debugProgress) return 0;
  const last = debugProgress.lastCompletedDate;
  const completedDates = (debugProgress.completed || []).map((e) => e.date);
  if (last === today || last === shiftDate(today, -1)) {
    return (debugProgress.streak || 0) + (hasUncreditedRecentFreeze(debugProgress, today, completedDates) ? 1 : 0);
  }
  if (last === shiftDate(today, -2) && (debugProgress.streakFreezers || 0) > 0) {
    return (debugProgress.streak || 0) + 1;
  }
  return 0;
}

// Total XP earned in the Debugging Arena. Entries saved before XP existed
// get the base XP for their level.
function debugXpTotal(debugProgress, levelOf) {
  if (!debugProgress) return 0;
  return debugProgress.completed.reduce((sum, entry) => {
    if (!entry.correct) return sum;
    if (typeof entry.xp === 'number') return sum + entry.xp;
    return sum + (BUG_XP[levelOf(entry.bugId)] || 0);
  }, 0);
}

function challengeXpTotal(challengeProgress) {
  if (!challengeProgress) return 0;
  return challengeProgress.solved.reduce(
    (sum, entry) => sum + (challengeXpById.get(entry.challengeId) || 0),
    0,
  );
}

module.exports = {
  BUG_XP,
  FREEZER_MILESTONES,
  dateInIndia,
  shiftDate,
  midnight,
  nextUnlockAt,
  bugXp,
  highestFreezerMilestone,
  hasUncreditedRecentFreeze,
  recordFrozenDay,
  liveStreak,
  debugXpTotal,
  challengeXpTotal,
};
