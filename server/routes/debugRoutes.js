const express = require('express');
const DebugProgress = require('../models/DebugProgress');
const { protect } = require('../middleware/authMiddleware');
const { BUGS, BUG_CATEGORIES } = require('../data/debugBugs');
const {
  dateInIndia,
  shiftDate,
  nextUnlockAt,
  bugXp,
  highestFreezerMilestone,
  hasUncreditedRecentFreeze,
  recordFrozenDay,
  liveStreak,
} = require('../utils/progress');
const { syncBadgesQuietly } = require('../utils/badges');
const { xpOf, xpGain } = require('../utils/periodXp');

const router = express.Router();

const bugsById = new Map(BUGS.map((bug) => [bug.id, bug]));

function categoryLabel(id) {
  return BUG_CATEGORIES.find((c) => c.id === id)?.label || id;
}

// What a student sees before answering: no answer, explanation or meme.
function publicBug(bug) {
  return {
    id: bug.id,
    category: bug.category,
    categoryLabel: categoryLabel(bug.category),
    level: bug.level,
    code: bug.code,
    options: bug.options,
  };
}

// Full details, only for challenges the student has already submitted.
function revealedBug(bug, entry) {
  return {
    ...publicBug(bug),
    answer: bug.answer,
    explanation: bug.explanation,
    meme: bug.meme,
    picked: entry.picked,
    correct: entry.correct,
    date: entry.date,
    xp: entry.correct ? entry.xp ?? bugXp(bug.level, 0) : 0,
  };
}

async function stats(progress, today) {
  const completed = progress.completed.filter((entry) => bugsById.has(entry.bugId));
  const activeDates = [...new Set(completed.map((e) => e.date))];
  const activeSet = new Set(activeDates);
  const frozenDates = [
    ...new Set([
      ...(progress.frozenDates || []),
      ...(progress.lastFreezerUsedDate ? [progress.lastFreezerUsedDate] : []),
    ]),
  ].filter((d) => !activeSet.has(d));
  return {
    streak: liveStreak(progress, today),
    bestStreak: progress.bestStreak,
    streakFreezers: progress.streakFreezers || 0,
    freezerSavedYesterday: progress.lastFreezerUsedDate === shiftDate(today, -1),
    completedCount: completed.length,
    correctCount: completed.filter((entry) => entry.correct).length,
    totalBugs: BUGS.length,
    xp: (await xpOf(progress.user)).sections.debug, // after the daily limit, as on the leaderboard
    // Days a bug was attempted (these build the streak).
    activeDates,
    // Days preserved by a streak freezer.
    frozenDates,
  };
}

function history(progress) {
  return progress.completed
    .filter((entry) => bugsById.has(entry.bugId))
    .map((entry) => revealedBug(bugsById.get(entry.bugId), entry))
    .reverse();
}

async function getProgress(userId) {
  return DebugProgress.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId } },
    { new: true, upsert: true },
  );
}

async function reconcileStreak(progress, today) {
  const yesterday = shiftDate(today, -1);
  const twoDaysAgo = shiftDate(today, -2);
  const last = progress.lastCompletedDate;
  if (!last) return progress;

  if (last === today || last === yesterday) {
    const completedDates = progress.completed.map((e) => e.date);
    if (hasUncreditedRecentFreeze(progress, today, completedDates)) {
      progress.streak = (progress.streak || 0) + 1;
      progress.bestStreak = Math.max(progress.bestStreak || 0, progress.streak);
      recordFrozenDay(progress, progress.lastFreezerUsedDate);
      await progress.save();
    }
    return progress;
  }

  if (last === twoDaysAgo && (progress.streakFreezers || 0) > 0) {
    progress.streakFreezers -= 1;
    progress.streak = (progress.streak || 0) + 1;
    progress.bestStreak = Math.max(progress.bestStreak || 0, progress.streak);
    progress.lastCompletedDate = yesterday;
    progress.lastFreezerUsedDate = yesterday;
    recordFrozenDay(progress, yesterday);
    await progress.save();
    return progress;
  }

  if (progress.streak > 0 || progress.streakFreezers > 0 || progress.freezerGranted || progress.freezerMilestone > 0) {
    progress.streak = 0;
    progress.streakFreezers = 0;
    progress.freezerGranted = false;
    progress.freezerMilestone = 0;
    await progress.save();
  }
  return progress;
}

// GET /api/debug/today: today's challenge (or today's result), stats and history.
router.get('/today', protect, async (req, res) => {
  try {
    const today = dateInIndia();
    const progress = await reconcileStreak(await getProgress(req.user._id), today);
    const base = {
      today,
      nextUnlockAt: nextUnlockAt(today),
      stats: await stats(progress, today),
      history: history(progress),
    };

    const doneToday = progress.completed.find(
      (entry) => entry.date === today && bugsById.has(entry.bugId),
    );
    if (doneToday) {
      return res.json({
        ...base,
        status: 'done',
        result: revealedBug(bugsById.get(doneToday.bugId), doneToday),
      });
    }

    // Keep today's assignment stable; otherwise pick a new unseen bug.
    let bug =
      progress.current?.date === today ? bugsById.get(progress.current.bugId) : null;

    if (!bug) {
      const completedIds = new Set(progress.completed.map((entry) => entry.bugId));
      const remaining = BUGS.filter((b) => !completedIds.has(b.id));

      if (!remaining.length) {
        return res.json({ ...base, status: 'all-done' });
      }

      bug = remaining[Math.floor(Math.random() * remaining.length)];
      progress.current = { bugId: bug.id, date: today };
      await progress.save();
    }

    return res.json({ ...base, status: 'open', challenge: publicBug(bug) });
  } catch (error) {
    console.error('Debug today error:', error);
    return res.status(500).json({ message: 'Could not load today\'s challenge.' });
  }
});

// POST /api/debug/submit { bugId, picked }: answer today's challenge once.
router.post('/submit', protect, async (req, res) => {
  try {
    const { bugId, picked } = req.body;
    const bug = bugsById.get(bugId);

    if (!bug || !Number.isInteger(picked) || picked < 0 || picked >= bug.options.length) {
      return res.status(400).json({ message: 'Invalid answer.' });
    }

    const today = dateInIndia();
    const progress = await reconcileStreak(await getProgress(req.user._id), today);

    if (progress.current?.bugId !== bugId || progress.current?.date !== today) {
      return res.status(409).json({
        message: 'This is not your challenge for today. Refresh to load it.',
      });
    }

    // Any attempt today keeps the streak going; only a correct fix earns XP.
    // Freezers are granted at streak milestones: 11 (>10), 50, 100, 175, 250, 365, 500+ (every 100).
    const correct = picked === bug.answer;
    const yesterday = shiftDate(today, -1);
    const continued = progress.lastCompletedDate === yesterday;
    const streak = continued ? (progress.streak || 0) + 1 : 1;
    let streakFreezers = continued ? (progress.streakFreezers || 0) : 0;
    let freezerMilestone = continued ? (progress.freezerMilestone || (progress.freezerGranted ? 11 : 0)) : 0;
    const reachedMilestone = highestFreezerMilestone(streak);
    if (reachedMilestone > freezerMilestone) {
      streakFreezers += 1;
      freezerMilestone = reachedMilestone;
    }
    const freezerGranted = freezerMilestone > 0;
    const entry = { bugId, picked, correct, date: today, xp: correct ? bugXp(bug.level, streak) : 0 };
    const streakUpdate = {
      streak,
      bestStreak: Math.max(progress.bestStreak || 0, streak),
      lastCompletedDate: today,
      streakFreezers,
      freezerGranted,
      freezerMilestone,
    };

    // Only succeeds if today's challenge is still unanswered, so a double
    // submit can't count twice.
    const updated = await DebugProgress.findOneAndUpdate(
      { _id: progress._id, 'current.bugId': bugId, 'current.date': today },
      {
        $push: { completed: entry },
        $unset: { current: '' },
        $set: streakUpdate,
      },
      { new: true },
    );

    if (!updated) {
      return res.status(409).json({ message: 'You already answered today\'s challenge.' });
    }

    const newBadges = await syncBadgesQuietly(req.user._id);

    return res.json({
      status: 'done',
      today,
      nextUnlockAt: nextUnlockAt(today),
      result: revealedBug(bug, entry),
      stats: await stats(updated, today),
      gain: await xpGain(req.user._id, 'debug', entry.xp),
      history: history(updated),
      newBadges,
    });
  } catch (error) {
    console.error('Debug submit error:', error);
    return res.status(500).json({ message: 'Could not submit your answer.' });
  }
});

module.exports = router;
