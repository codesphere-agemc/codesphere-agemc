// Aptitude preparation: catalogue, practice, tests, progress, daily challenge.
// Answers, explanations and scores are worked out here on the server only.
const express = require('express');
const mongoose = require('mongoose');
const { CATEGORIES, PLACEMENT_TRACKS, DIFFICULTIES, topicIndex } = require('../data/aptitudeTopics');
const { AptitudeQuestion, AptitudeAttempt, AptitudeProgress, AptitudeTest, AptitudeTestAttempt, AptitudeDailyAttempt } = require('../models/Aptitude');
const { topicTestSlug } = require('../data/aptitudeTopicTests');
const { protect } = require('../middleware/authMiddleware');
const { dateInIndia, shiftDate, highestFreezerMilestone, hasUncreditedRecentFreeze, recordFrozenDay } = require('../utils/progress');
const resources = require('../data/aptitudeResources');
const { syncBadges } = require('../utils/badges');
const { xpOf, xpGain } = require('../utils/periodXp');
const { addMistakes, countsFor } = require('../utils/revision');

// Badges newly earned by a student; never fails the request that triggered it.
async function newBadgesFor(userId) {
  try {
    const { newBadges } = await syncBadges(userId);
    return (newBadges || []).map((b) => ({ id: b.id, name: b.name, emoji: b.emoji }));
  } catch {
    return [];
  }
}

const router = express.Router();

const LEVELS = [
  { name: 'Beginner', min: 0 },
  { name: 'Learner', min: 25 },
  { name: 'Practitioner', min: 100 },
  { name: 'Problem Solver', min: 250 },
  { name: 'Aptitude Pro', min: 500 },
];
const levelFor = (correct) => {
  const index = LEVELS.reduce((found, level, i) => (correct >= level.min ? i : found), 0);
  return { name: LEVELS[index].name, next: LEVELS[index + 1] || null, index };
};

// A streak counts while the last active day is today or yesterday, or 2 days ago
// when the student has a streak freezer to cover the missed day (+1 for the frozen day).
const liveStreak = (progress, today = dateInIndia()) => {
  if (!progress) return 0;
  const last = progress.lastActiveDay;
  if (last === today || last === shiftDate(today, -1)) {
    return (progress.streak || 0) + (hasUncreditedRecentFreeze(progress, today) ? 1 : 0);
  }
  if (last === shiftDate(today, -2) && (progress.streakFreezers || 0) > 0) {
    return (progress.streak || 0) + 1;
  }
  return 0;
};

async function reconcileAptitudeStreak(progress, today = dateInIndia()) {
  if (!progress) return progress;
  const yesterday = shiftDate(today, -1);
  const twoDaysAgo = shiftDate(today, -2);
  const last = progress.lastActiveDay;
  if (!last) return progress;

  if (last === today || last === yesterday) {
    if (hasUncreditedRecentFreeze(progress, today)) {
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
    progress.lastActiveDay = yesterday;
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

// Totals for one student (or null for a guest).
async function summaryFor(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const [totals] = await AptitudeAttempt.aggregate([
    { $match: { user: uid } },
    {
      $group: {
        _id: null,
        attempts: { $sum: 1 },
        correctAnswers: { $sum: { $cond: ['$correct', 1, 0] } },
        seconds: { $sum: '$seconds' },
        questions: { $addToSet: '$question' },
      },
    },
  ]);
  const solved = await AptitudeAttempt.distinct('question', { user: uid, correct: true });
  const rawProgress = await AptitudeProgress.findOne({ user: uid });
  const progress = rawProgress ? await reconcileAptitudeStreak(rawProgress) : null;
  const attempts = totals?.attempts || 0;
  const correctAnswers = totals?.correctAnswers || 0;
  const streak = liveStreak(progress);
  const { sections } = await xpOf(userId); // after the daily limit, as on the leaderboard
  return {
    questionsAttempted: totals?.questions.length || 0,
    questionsSolved: solved.length,
    answers: attempts,
    accuracy: attempts ? Math.round((correctAnswers / attempts) * 100) : 0,
    practiceSeconds: totals?.seconds || 0,
    xp: sections.aptitude,
    streak,
    bestStreak: progress?.bestStreak || 0,
    streakFreezers: streak > 0 ? (progress?.streakFreezers || 0) : 0,
    bookmarks: progress?.bookmarks?.length || 0,
    mistakes: (progress?.mistakes || []).filter((m) => !m.understood).length,
    toRevise: progress ? [...(await countsFor([progress])).values()][0] : 0,
    level: levelFor(solved.length),
  };
}

// GET /api/aptitude/catalog: categories, topics and how many published
// questions each has (public).
router.get('/catalog', async (req, res) => {
  const counts = await AptitudeQuestion.aggregate([
    { $match: { status: 'published' } },
    { $group: { _id: { topic: '$topic', difficulty: '$difficulty' }, n: { $sum: 1 } } },
  ]);
  const byTopic = new Map();
  counts.forEach(({ _id, n }) => {
    const row = byTopic.get(_id.topic) || { total: 0 };
    row.total += n;
    row[_id.difficulty] = n;
    byTopic.set(_id.topic, row);
  });
  res.json({
    categories: CATEGORIES.map((c) => {
      const topics = c.topics.map((t) => ({ ...t, questions: byTopic.get(t.slug)?.total || 0, byDifficulty: byTopic.get(t.slug) || {} }));
      return { ...c, topics, questions: topics.reduce((sum, t) => sum + t.questions, 0), resources: resources.categoryLinks(c.slug) };
    }),
    tracks: PLACEMENT_TRACKS.map((t) => ({ ...t, resources: resources.trackLinks(t.slug) })),
    resources: resources.generalLinks(),
    difficulties: DIFFICULTIES,
  });
});

// GET /api/aptitude/topics/:slug: one topic with its question counts (public).
router.get('/topics/:slug', async (req, res) => {
  const topic = topicIndex.get(String(req.params.slug));
  if (!topic) return res.status(404).json({ message: 'Topic not found.' });
  const rows = await AptitudeQuestion.aggregate([
    { $match: { status: 'published', topic: topic.slug } },
    { $group: { _id: '$difficulty', n: { $sum: 1 }, avgSeconds: { $avg: '$estimatedSeconds' } } },
  ]);
  const byDifficulty = Object.fromEntries(rows.map((r) => [r._id, r.n]));
  const category = CATEGORIES.find((c) => c.slug === topic.category);
  // The topic's 10-question mini-test, if it has one.
  const miniTest = await AptitudeTest.findOne({ slug: topicTestSlug(topic.slug), kind: 'topic', status: 'published' })
    .select('slug title durationMinutes sections').lean();
  res.json({
    topic: {
      ...topic,
      color: category.color,
      icon: category.icon,
      questions: rows.reduce((sum, r) => sum + r.n, 0),
      byDifficulty,
      avgSeconds: rows.length ? Math.round(rows.reduce((s, r) => s + r.avgSeconds * r.n, 0) / rows.reduce((s, r) => s + r.n, 0)) : 0,
    },
    siblings: category.topics.map((t) => ({ slug: t.slug, name: t.name })),
    resources: resources.topicLinks(topic.slug),
    test: miniTest ? { slug: miniTest.slug, title: miniTest.title, durationMinutes: miniTest.durationMinutes, questionCount: miniTest.sections.reduce((s, x) => s + x.count, 0) } : null,
  });
});

// GET /api/aptitude/me: the signed-in student's aptitude summary.
router.get('/me', protect, async (req, res) => {
  res.json({ summary: await summaryFor(req.user._id) });
});

// =====================================================================
// Practice
// =====================================================================

// XP for the first correct answer to a question (configurable).
const XP_BY_DIFFICULTY = { 'very-easy': 2, easy: 4, medium: 6, hard: 10 };
// Daily goals, each paid once per day.
const DAILY_GOALS = [
  { key: 'answered5', count: 5, xp: 10, label: 'Answer 5 questions today' },
  { key: 'answered10', count: 10, xp: 20, label: 'Answer 10 questions today' },
];
const STREAK_BONUS = { every: 7, xp: 25 };
const PAGE_SIZE = 20;
const DIFF_ORDER = Object.fromEntries(DIFFICULTIES.map((d, i) => [d, i]));
const isId = (id) => mongoose.Types.ObjectId.isValid(id);

// What a student may see before answering: never the answer or explanation.
function publicQuestion(q, state = {}) {
  const topic = topicIndex.get(q.topic);
  return {
    id: String(q._id),
    code: q.code,
    title: q.title,
    statement: q.statement,
    options: q.options,
    category: q.category,
    topic: q.topic,
    topicName: topic?.name || q.topic,
    difficulty: q.difficulty,
    estimatedSeconds: q.estimatedSeconds,
    marks: q.marks,
    hasHint: Boolean(q.hint),
    bookmarked: Boolean(state.bookmarked),
    state: state.state || 'new', // new | correct | wrong
  };
}

const solutionOf = (q) => ({
  answer: q.answer,
  explanation: q.explanation,
  shortcut: q.shortcut,
});

async function myPracticeState(userId) {
  const [solved, attempted, progress] = await Promise.all([
    AptitudeAttempt.distinct('question', { user: userId, correct: true }),
    AptitudeAttempt.distinct('question', { user: userId }),
    AptitudeProgress.findOne({ user: userId }).select('bookmarks').lean(),
  ]);
  return {
    solved: new Set(solved.map(String)),
    attempted: new Set(attempted.map(String)),
    bookmarks: new Set((progress?.bookmarks || []).map((b) => String(b.question))),
  };
}

const stateFor = (mine, id) => ({
  bookmarked: mine.bookmarks.has(id),
  state: mine.solved.has(id) ? 'correct' : mine.attempted.has(id) ? 'wrong' : 'new',
});

async function findPublished(id) {
  if (!isId(id)) return null;
  return AptitudeQuestion.findOne({ _id: id, status: 'published' }).lean();
}

// GET /api/aptitude/practice?category=&topic=&difficulty=&status=&page=
// status: new | attempted | correct | wrong | bookmarked
router.get('/practice', protect, async (req, res) => {
  const filter = { status: 'published' };
  if (CATEGORIES.some((c) => c.slug === req.query.category)) filter.category = req.query.category;
  if (topicIndex.has(req.query.topic)) filter.topic = req.query.topic;
  if (DIFFICULTIES.includes(req.query.difficulty)) filter.difficulty = req.query.difficulty;

  const mine = await myPracticeState(req.user._id);
  const ids = (set) => [...set].map((x) => new mongoose.Types.ObjectId(x));
  const status = String(req.query.status || '');
  if (status === 'new') filter._id = { $nin: ids(mine.attempted) };
  if (status === 'attempted') filter._id = { $in: ids(mine.attempted) };
  if (status === 'correct') filter._id = { $in: ids(mine.solved) };
  if (status === 'wrong') filter._id = { $in: ids(mine.attempted).filter((x) => !mine.solved.has(String(x))) };
  if (status === 'bookmarked') filter._id = { $in: ids(mine.bookmarks) };

  const all = await AptitudeQuestion.find(filter)
    .select('code title statement options category topic difficulty estimatedSeconds marks hint')
    .lean();
  // Unsolved first, then topic order, easiest first, then code.
  const isSolved = (q) => Number(mine.solved.has(String(q._id)));
  const topicOrder = (q) => {
    const t = topicIndex.get(q.topic);
    return (CATEGORIES.findIndex((c) => c.slug === q.category) * 100) + (t?.order ?? 99);
  };
  all.sort((a, b) => isSolved(a) - isSolved(b) || topicOrder(a) - topicOrder(b) || DIFF_ORDER[a.difficulty] - DIFF_ORDER[b.difficulty] || a.code.localeCompare(b.code));

  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const slice = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  res.json({
    total: all.length,
    page,
    pages,
    questions: slice.map((q) => publicQuestion(q, stateFor(mine, String(q._id)))),
  });
});

// GET /api/aptitude/questions/:id/hint
router.get('/questions/:id/hint', protect, async (req, res) => {
  const q = await findPublished(req.params.id);
  if (!q) return res.status(404).json({ message: 'Question not found.' });
  res.json({ hint: q.hint || 'No hint for this one. Try working it out step by step.' });
});

// Whether a student has been shown a question's solution: by answering it, by opening it
// ("Show solution", friend challenges), or in the result of a finished mock test or daily
// challenge, which show every solution, skipped questions included.
async function solutionSeen(userId, questionId) {
  const seen = await Promise.all([
    AptitudeAttempt.exists({ user: userId, question: questionId }),
    AptitudeProgress.exists({ user: userId, revealed: questionId }),
    AptitudeTestAttempt.exists({ user: userId, status: { $ne: 'in-progress' }, 'items.question': questionId }),
    AptitudeDailyAttempt.exists({ user: userId, submittedAt: { $ne: null }, 'answers.question': questionId }),
  ]);
  return seen.some(Boolean);
}

// POST /api/aptitude/questions/:id/reveal: show the solution without answering.
// Revealing it for the first time means that question earns no XP later.
router.post('/questions/:id/reveal', protect, async (req, res) => {
  const q = await findPublished(req.params.id);
  if (!q) return res.status(404).json({ message: 'Question not found.' });
  const seen = await solutionSeen(req.user._id, q._id);
  if (!seen) {
    await AptitudeProgress.updateOne({ user: req.user._id }, { $addToSet: { revealed: q._id } }, { upsert: true });
  }
  res.json({ ...solutionOf(q), xpForfeited: !seen });
});

// POST /api/aptitude/questions/:id/bookmark: toggle.
router.post('/questions/:id/bookmark', protect, async (req, res) => {
  const q = await findPublished(req.params.id);
  if (!q) return res.status(404).json({ message: 'Question not found.' });
  const removed = await AptitudeProgress.findOneAndUpdate(
    { user: req.user._id, 'bookmarks.question': q._id },
    { $pull: { bookmarks: { question: q._id } } },
    { returnDocument: 'after' },
  );
  if (removed) return res.json({ bookmarked: false });
  await AptitudeProgress.updateOne({ user: req.user._id }, { $push: { bookmarks: { question: q._id, at: new Date() } } }, { upsert: true });
  return res.json({ bookmarked: true });
});

// Update the practice streak and pay any daily goals / streak bonus once.
async function afterAnswer(userId, today) {
  const yesterday = shiftDate(today, -1);
  const progress = await reconcileAptitudeStreak(
    await AptitudeProgress.findOneAndUpdate(
      { user: userId },
      { $setOnInsert: { user: userId } },
      { upsert: true, returnDocument: 'after' },
    ),
    today,
  );
  if (progress.lastActiveDay !== today) {
    const continued = progress.lastActiveDay === yesterday;
    progress.streak = continued ? (progress.streak || 0) + 1 : 1;
    progress.bestStreak = Math.max(progress.bestStreak || 0, progress.streak);
    progress.lastActiveDay = today;
    let streakFreezers = continued ? (progress.streakFreezers || 0) : 0;
    let freezerMilestone = continued ? (progress.freezerMilestone || (progress.freezerGranted ? 11 : 0)) : 0;
    const reachedMilestone = highestFreezerMilestone(progress.streak);
    if (reachedMilestone > freezerMilestone) {
      streakFreezers += 1;
      freezerMilestone = reachedMilestone;
    }
    const freezerGranted = freezerMilestone > 0;
    progress.streakFreezers = streakFreezers;
    progress.freezerMilestone = freezerMilestone;
    progress.freezerGranted = freezerGranted;
    await AptitudeProgress.updateOne(
      { _id: progress._id, lastActiveDay: { $ne: today } },
      {
        $set: {
          streak: progress.streak,
          bestStreak: progress.bestStreak,
          lastActiveDay: today,
          streakFreezers,
          freezerGranted,
          freezerMilestone,
        },
      },
    );
  }

  const rewards = [];
  const claim = async (key, xp, label) => {
    // Atomic: only the first request to add this key gets the XP.
    const updated = await AptitudeProgress.findOneAndUpdate(
      { user: userId, goalsClaimed: { $ne: key } },
      { $addToSet: { goalsClaimed: key }, $inc: { bonusXp: xp } },
    );
    if (updated) rewards.push({ label, xp });
  };
  const answeredToday = await AptitudeAttempt.countDocuments({ user: userId, day: today, mode: 'practice' });
  for (const goal of DAILY_GOALS) {
    if (answeredToday >= goal.count) await claim(`${today}:${goal.key}`, goal.xp, goal.label);
  }
  if (progress.streak > 0 && progress.streak % STREAK_BONUS.every === 0) {
    await claim(`${today}:streak${progress.streak}`, STREAK_BONUS.xp, `${progress.streak}-day streak`);
  }
  return {
    rewards,
    streak: progress.streak,
    bestStreak: progress.bestStreak || progress.streak,
    streakFreezers: progress.streakFreezers || 0,
    answeredToday,
  };
}

// Saves one practice answer: XP, notebook, streak and goals. Returns what the page shows.
// selected is null for "I don't know" (smart revision only).
async function recordAnswer(userId, q, selected, time) {
  const seconds = Math.min(7200, Math.max(0, Math.round(Number(time) || 0)));
  const correct = selected === q.answer;
  const today = dateInIndia();

  // XP only for getting it right before seeing the solution, which every answer shows.
  // XP already earned under earlier rules is kept.
  const seen = await solutionSeen(userId, q._id);
  let xp = correct && !seen ? XP_BY_DIFFICULTY[q.difficulty] || 0 : 0;
  const record = { user: userId, question: q._id, category: q.category, topic: q.topic, difficulty: q.difficulty, ...(selected === null ? {} : { selected }), correct, seconds, mode: 'practice', day: today };
  try {
    await AptitudeAttempt.create({ ...record, xp });
  } catch (error) {
    if (error.code !== 11000) throw error;
    // A parallel request already took this question's XP.
    xp = 0;
    await AptitudeAttempt.create({ ...record, xp: 0 });
  }

  if (!correct) await addMistakes(userId, [q._id]);

  const after = await afterAnswer(userId, today);
  return {
    correct,
    ...solutionOf(q),
    selected,
    seconds,
    xp,
    seen, // the solution had been shown before, so no XP
    rewards: after.rewards,
    streak: after.streak,
    gain: await xpGain(userId, 'aptitude', xp + after.rewards.reduce((sum, r) => sum + r.xp, 0)),
    answeredToday: after.answeredToday,
    goals: DAILY_GOALS.map((g) => ({ ...g, done: after.answeredToday >= g.count })),
    badges: correct ? await newBadgesFor(userId) : [],
  };
}

// POST /api/aptitude/questions/:id/answer { selected, seconds }
router.post('/questions/:id/answer', protect, async (req, res) => {
  const q = await findPublished(req.params.id);
  if (!q) return res.status(404).json({ message: 'Question not found.' });
  const selected = Number(req.body?.selected);
  if (!Number.isInteger(selected) || selected < 0 || selected >= q.options.length) {
    return res.status(400).json({ message: 'Choose one of the options.' });
  }
  res.json(await recordAnswer(req.user._id, q, selected, req.body?.seconds));
});

module.exports = router;
module.exports.summaryFor = summaryFor;
module.exports.liveStreak = liveStreak;
module.exports.reconcileAptitudeStreak = reconcileAptitudeStreak;
module.exports.afterAnswer = afterAnswer;
module.exports.recordAnswer = recordAnswer;
module.exports.publicQuestion = publicQuestion;
module.exports.newBadgesFor = newBadgesFor;
module.exports.DAILY_GOALS = DAILY_GOALS;
module.exports.STREAK_BONUS = STREAK_BONUS;
