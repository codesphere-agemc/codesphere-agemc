// XP earned in a period: the weekly board, the half-year race and birthdays.
const mongoose = require('mongoose');
const DebugProgress = require('../models/DebugProgress');
const ChallengeProgress = require('../models/ChallengeProgress');
const { huntXp } = require('./activity');
const { openSourceXp } = require('./openSource');
const { BUGS } = require('../data/debugBugs');
const { debugXpTotal, challengeXpTotal } = require('./progress');

const bugLevels = new Map(BUGS.map((bug) => [bug.id, bug.level]));
const levelOf = (bugId) => bugLevels.get(bugId);

// XP earned between `since` and `until` (exclusive; null = up to now) across
// every section: debug arena, challenges, reverse coding, aptitude (with goal
// and streak bonuses), build challenges, guided projects and merged GitHub
// pull requests. Returns { scores, github }: Maps of userId -> XP.
// userIds limits it to some members. A part that fails to load counts as nothing,
// unless strict is set: then it throws (for XP that is saved for good).
async function periodScores(since, until = null, userIds = null, { strict = false } = {}) {
  const { ReverseAttempt } = require('../models/Reverse');
  const { AptitudeAttempt, AptitudeTestAttempt, AptitudeDailyAttempt, AptitudeProgress } = require('../models/Aptitude');
  const { DAILY_GOALS, STREAK_BONUS } = require('../routes/aptitudeRoutes');
  const goalXp = new Map(DAILY_GOALS.map((g) => [g.key, g.xp]));
  // Goal keys look like 2026-11-30:answered5, so the day is in the key.
  const dayOf = (date) => date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const sinceDay = dayOf(since);
  const untilDay = until ? dayOf(until) : null;
  const { BuildSubmission } = require('../models/BuildChallenge');
  const { Project } = require('../models/Project');
  const GUIDED_XP = { Beginner: 50, Intermediate: 100, Advanced: 150 };
  const window = until ? { $gte: since, $lt: until } : { $gte: since };
  const inWindow = (date) => date >= since && (!until || date < until);
  const none = (error) => { if (strict) throw error; return []; };
  const ids = userIds?.map((id) => new mongoose.Types.ObjectId(String(id)));
  const mine = ids ? { user: { $in: ids } } : {};

  const [debugDocs, challengeDocs, reverse, practice, tests, dailies, builds, guided, aptGoals, github, hunt] = await Promise.all([
    DebugProgress.find({ ...mine, 'completed.completedAt': window }).select('user completed').lean().catch(none),
    ChallengeProgress.find({ ...mine, 'solved.solvedAt': window }).select('user solved').lean().catch(none),
    // Reverse XP is the best score per challenge, so count only the gain in the window.
    ReverseAttempt.aggregate([
      { $match: { ...mine, kind: 'submit', createdAt: until ? { $lt: until } : { $exists: true } } },
      { $group: {
        _id: { user: '$user', challenge: '$challenge' },
        before: { $max: { $cond: [{ $lt: ['$createdAt', since] }, '$score', 0] } },
        during: { $max: { $cond: [{ $gte: ['$createdAt', since] }, '$score', 0] } },
      } },
      { $project: { gain: { $max: [0, { $subtract: ['$during', '$before'] }] } } },
      { $group: { _id: '$_id.user', xp: { $sum: '$gain' } } },
    ]).catch(none),
    AptitudeAttempt.aggregate([{ $match: { ...mine, createdAt: window } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    AptitudeTestAttempt.aggregate([{ $match: { ...mine, submittedAt: window } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    AptitudeDailyAttempt.aggregate([{ $match: { ...mine, submittedAt: window } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    BuildSubmission.aggregate([{ $match: { ...mine, status: 'passed', reviewedAt: window } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    Project.aggregate([
      { $match: { ...(ids ? { owner: { $in: ids } } : {}), status: 'published', guided: { $ne: null }, publishedAt: window } },
      { $lookup: { from: 'guidedprojects', localField: 'guided', foreignField: '_id', as: 'g', pipeline: [{ $project: { level: 1 } }] } },
      { $unwind: '$g' },
      { $group: { _id: { owner: '$owner', guided: '$guided' }, level: { $first: '$g.level' } } },
    ]).catch(none),
    AptitudeProgress.find({ ...mine, 'goalsClaimed.0': { $exists: true } }).select('user goalsClaimed').lean().catch(none),
    openSourceXp({ since, until, userIds }).catch((error) => new Map(none(error))),
    huntXp({ since, until, userIds }).catch((error) => new Map(none(error))),
  ]);

  const scores = new Map();
  const add = (id, xp) => {
    if (!xp) return;
    const key = String(id);
    scores.set(key, (scores.get(key) || 0) + xp);
  };
  debugDocs.forEach((d) => add(d.user, debugXpTotal({ completed: d.completed.filter((e) => inWindow(e.completedAt)) }, levelOf)));
  challengeDocs.forEach((d) => add(d.user, challengeXpTotal({ solved: d.solved.filter((e) => inWindow(e.solvedAt)) })));
  [...reverse, ...practice, ...tests, ...dailies, ...builds].forEach((r) => add(r._id, r.xp));
  guided.forEach((r) => add(r._id.owner, GUIDED_XP[r.level] || 0));
  // Aptitude daily-goal and streak bonuses claimed in the window.
  aptGoals.forEach((p) => p.goalsClaimed.forEach((key) => {
    const [day, goal] = String(key).split(':');
    if (!goal || day < sinceDay || (untilDay && day >= untilDay)) return;
    add(p.user, goal.startsWith('streak') ? STREAK_BONUS.xp : goalXp.get(goal) || 0);
  }));
  hunt.forEach((xp, id) => add(id, xp));
  const githubXp = new Map();
  github.forEach((entry, id) => {
    add(id, entry.xp);
    githubXp.set(id, entry.xp);
  });
  return { scores, github: githubXp };
}

module.exports = { periodScores };
