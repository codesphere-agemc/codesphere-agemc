const express = require('express');
const User = require('../models/User');
const DebugProgress = require('../models/DebugProgress');
const ChallengeProgress = require('../models/ChallengeProgress');
const UserBadge = require('../models/UserBadge');
const { badgesById, levelFor } = require('../utils/badges');
const { reverseSummary, forumSummary, aptitudeSummary, projectSummary } = require('../utils/activity');
const { optionalAuth } = require('../middleware/authMiddleware');
const { BUGS } = require('../data/debugBugs');
const {
  dateInIndia,
  liveStreak,
  debugXpTotal,
  challengeXpTotal,
} = require('../utils/progress');

const router = express.Router();

const MAX_ROWS = 100;
const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

const bugLevels = new Map(BUGS.map((bug) => [bug.id, bug.level]));
const levelOf = (bugId) => bugLevels.get(bugId);

// Sort orders. The first value decides the rank; the rest break ties in
// display order only.
const SORTS = {
  xp: (a, b) => b.xp - a.xp || b.streak - a.streak || a.name.localeCompare(b.name),
  streak: (a, b) => b.streak - a.streak || b.bestStreak - a.bestStreak || b.xp - a.xp
    || a.name.localeCompare(b.name),
};

// Competition ranking (1, 1, 3): rows sorted by `key`; ties on the main
// metric share a rank.
function assignRanks(sortedRows, key) {
  let previous = null;
  sortedRows.forEach((row, index) => {
    const value = row[key];
    const rank = previous && previous.value === value ? previous.rank : index + 1;
    row.ranks = { ...row.ranks, [key]: rank };
    previous = { value, rank };
  });
}

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

// Guests see "Asha R."; signed-in students see full names.
function displayName(name, isGuest) {
  if (!isGuest) return name;
  const [first, ...rest] = name.split(/\s+/).filter(Boolean);
  const last = rest.pop();
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

// GET /api/leaderboard?sort=xp|streak&year=1st%20Year
router.get('/', optionalAuth, async (req, res) => {
  try {
    const sort = SORTS[req.query.sort] ? req.query.sort : 'xp';
    const year = YEARS.includes(req.query.year) ? req.query.year : null;
    const isGuest = !req.user;
    const today = dateInIndia();

    const [users, debugDocs, challengeDocs, badgeDocs] = await Promise.all([
      User.find({ role: 'user', ...(year ? { yearOfStudy: year } : {}) })
        .select('name username yearOfStudy collegeName createdAt badgeShowcase profileImage')
        .lean(),
      DebugProgress.find().select('user completed streak bestStreak lastCompletedDate').lean(),
      ChallengeProgress.find().select('user solved').lean(),
      UserBadge.find().select('user badgeId').lean(),
    ]);
    const [reverseByUser, forumByUser, aptitudeByUser, projectsByUser] = await Promise.all([reverseSummary(), forumSummary(), aptitudeSummary(), projectSummary()]);

    // Earned badge ids per student (only badges that still exist).
    const badgesByUser = new Map();
    badgeDocs.forEach((doc) => {
      if (!badgesById.has(doc.badgeId)) return;
      const key = String(doc.user);
      badgesByUser.set(key, [...(badgesByUser.get(key) || []), doc.badgeId]);
    });

    const debugByUser = new Map(debugDocs.map((doc) => [String(doc.user), doc]));
    const challengeByUser = new Map(challengeDocs.map((doc) => [String(doc.user), doc]));

    const rows = users
      .map((user) => {
        const id = String(user._id);
        const debug = debugByUser.get(id);
        const challenge = challengeByUser.get(id);
        const debugXp = debugXpTotal(debug, levelOf);
        const challengeXp = challengeXpTotal(challenge);

        const answered = debug ? debug.completed.length : 0;
        const fixed = debug ? debug.completed.filter((e) => e.correct).length : 0;

        const badges = badgesByUser.get(id) || [];

        return {
          id,
          badges,
          badgeCount: badges.length,
          showcase: (user.badgeShowcase || []).filter((b) => badges.includes(b)),
          name: user.name,
          username: user.username || '',
          avatar: user.profileImage?.url || '',
          year: user.yearOfStudy,
          college: user.collegeName,
          memberSince: user.createdAt,
          xp: debugXp + challengeXp + (reverseByUser.get(id)?.xp || 0) + (aptitudeByUser.get(id)?.xp || 0) + (projectsByUser.get(id)?.xp || 0),
          projectXp: projectsByUser.get(id)?.xp || 0,
          aptitudeXp: aptitudeByUser.get(id)?.xp || 0,
          reverseXp: reverseByUser.get(id)?.xp || 0,
          reverseSolved: reverseByUser.get(id)?.solved || 0,
          acceptedAnswers: forumByUser.get(id)?.acceptedAnswers || 0,
          debugXp,
          challengeXp,
          streak: liveStreak(debug, today),
          bestStreak: debug?.bestStreak || 0,
          bugsFixed: fixed,
          bugsAnswered: answered,
          accuracy: answered ? Math.round((fixed / answered) * 100) : 0,
          challengesSolved: challenge ? challenge.solved.length : 0,
        };
      })
      .map((row) => {
        const level = levelFor(row.xp);
        return { ...row, level: { name: level.name, emoji: level.emoji } };
      })
      // Only students who have played appear on the board.
      .filter((row) => row.xp > 0 || row.bestStreak > 0);

    // Rank on both boards so profiles can show both; then order by `sort`.
    for (const key of Object.keys(SORTS)) {
      assignRanks(rows.sort(SORTS[key]), key);
    }
    rows.sort(SORTS[sort]);
    rows.forEach((row) => {
      row.rank = row.ranks[sort];
    });

    const publicRow = (row) => ({
      ...row,
      name: displayName(row.name, isGuest),
      initials: initials(row.name),
      id: undefined,
      isMe: Boolean(req.user && String(req.user._id) === row.id),
    });

    const meRow = req.user ? rows.find((row) => row.id === String(req.user._id)) : null;

    // Spotlight: the top student for each title (first in sort order wins ties).
    const top = (compare) => (rows.length ? [...rows].sort(compare)[0] : null);
    const champion = top(SORTS.xp);
    const streakLeader = top(SORTS.streak);
    const bestStreak = top((a, b) => b.bestStreak - a.bestStreak || SORTS.xp(a, b));
    const spotlight = {
      xp: champion?.xp ? publicRow(champion) : null,
      streak: streakLeader?.streak ? publicRow(streakLeader) : null,
      bestStreak: bestStreak?.bestStreak ? publicRow(bestStreak) : null,
    };

    return res.json({
      sort,
      year,
      today,
      totalPlayers: rows.length,
      rows: rows.slice(0, MAX_ROWS).map(publicRow),
      me: meRow ? publicRow(meRow) : null,
      spotlight,
      signedIn: !isGuest,
    });
  } catch (error) {
    console.error('Leaderboard error:', error);
    return res.status(500).json({ message: 'Could not load the leaderboard.' });
  }
});


// GET /api/leaderboard/weekly: XP earned in the last 7 days across every
// section (debug arena, challenges, reverse coding, aptitude, build
// challenges and guided projects). Cached for 2 minutes.
const WEEK_MS = 7 * 86400000;
const WEEKLY_CACHE_MS = 2 * 60 * 1000;
let weeklyCache = null;

async function weeklyScores(since) {
  const { ReverseAttempt } = require('../models/Reverse');
  const { AptitudeAttempt, AptitudeTestAttempt, AptitudeDailyAttempt, AptitudeProgress } = require('../models/Aptitude');
  const { DAILY_GOALS, STREAK_BONUS } = require('./aptitudeRoutes');
  const goalXp = new Map(DAILY_GOALS.map((g) => [g.key, g.xp]));
  // Goal keys look like 2026-11-30:answered5, so the day is in the key.
  const sinceDay = since.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const { BuildSubmission } = require('../models/BuildChallenge');
  const { Project } = require('../models/Project');
  const GUIDED_XP = { Beginner: 50, Intermediate: 100, Advanced: 150 };
  const recent = { $gte: since };
  const none = () => [];

  const [debugDocs, challengeDocs, reverse, practice, tests, dailies, builds, guided, aptGoals] = await Promise.all([
    DebugProgress.find({ 'completed.completedAt': recent }).select('user completed').lean().catch(none),
    ChallengeProgress.find({ 'solved.solvedAt': recent }).select('user solved').lean().catch(none),
    // Reverse XP is the best score per challenge, so count only the gain this week.
    ReverseAttempt.aggregate([
      { $match: { kind: 'submit' } },
      { $group: {
        _id: { user: '$user', challenge: '$challenge' },
        before: { $max: { $cond: [{ $lt: ['$createdAt', since] }, '$score', 0] } },
        week: { $max: { $cond: [{ $gte: ['$createdAt', since] }, '$score', 0] } },
      } },
      { $project: { gain: { $max: [0, { $subtract: ['$week', '$before'] }] } } },
      { $group: { _id: '$_id.user', xp: { $sum: '$gain' } } },
    ]).catch(none),
    AptitudeAttempt.aggregate([{ $match: { createdAt: recent } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    AptitudeTestAttempt.aggregate([{ $match: { submittedAt: recent } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    AptitudeDailyAttempt.aggregate([{ $match: { submittedAt: recent } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    BuildSubmission.aggregate([{ $match: { status: 'passed', reviewedAt: recent } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    Project.aggregate([
      { $match: { status: 'published', guided: { $ne: null }, publishedAt: recent } },
      { $lookup: { from: 'guidedprojects', localField: 'guided', foreignField: '_id', as: 'g', pipeline: [{ $project: { level: 1 } }] } },
      { $unwind: '$g' },
      { $group: { _id: { owner: '$owner', guided: '$guided' }, level: { $first: '$g.level' } } },
    ]).catch(none),
    AptitudeProgress.find({ 'goalsClaimed.0': { $exists: true } }).select('user goalsClaimed').lean().catch(none),
  ]);

  const scores = new Map();
  const add = (id, xp) => {
    if (!xp) return;
    const key = String(id);
    scores.set(key, (scores.get(key) || 0) + xp);
  };
  debugDocs.forEach((d) => add(d.user, debugXpTotal({ completed: d.completed.filter((e) => e.completedAt >= since) }, levelOf)));
  challengeDocs.forEach((d) => add(d.user, challengeXpTotal({ solved: d.solved.filter((e) => e.solvedAt >= since) })));
  [...reverse, ...practice, ...tests, ...dailies, ...builds].forEach((r) => add(r._id, r.xp));
  guided.forEach((r) => add(r._id.owner, GUIDED_XP[r.level] || 0));
  // Aptitude daily-goal and streak bonuses claimed this week.
  aptGoals.forEach((p) => p.goalsClaimed.forEach((key) => {
    const [day, goal] = String(key).split(':');
    if (!goal || day < sinceDay) return;
    add(p.user, goal.startsWith('streak') ? STREAK_BONUS.xp : goalXp.get(goal) || 0);
  }));
  return scores;
}

router.get('/weekly', optionalAuth, async (req, res) => {
  try {
    if (!weeklyCache || Date.now() - weeklyCache.at > WEEKLY_CACHE_MS) {
      const since = new Date(Date.now() - WEEK_MS);
      const [users, scores] = await Promise.all([
        User.find({ role: 'user' }).select('name username profileImage').lean(),
        weeklyScores(since),
      ]);
      const rows = users
        .map((u) => ({ id: String(u._id), name: u.name, username: u.username || '', avatar: u.profileImage?.url || '', xp: scores.get(String(u._id)) || 0 }))
        .filter((r) => r.xp > 0)
        .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
      assignRanks(rows, 'xp');
      rows.forEach((r) => { r.rank = r.ranks.xp; delete r.ranks; });
      weeklyCache = { at: Date.now(), since, rows };
    }
    const isGuest = !req.user;
    const myId = req.user ? String(req.user._id) : null;
    const pub = (r) => ({ ...r, id: undefined, name: displayName(r.name, isGuest), initials: initials(r.name), isMe: r.id === myId });
    const { rows, since } = weeklyCache;
    const me = myId ? rows.find((r) => r.id === myId) : null;
    return res.json({ period: 'week', since, total: rows.length, rows: rows.slice(0, 20).map(pub), me: me ? pub(me) : null });
  } catch (error) {
    console.error('Weekly leaderboard error:', error);
    return res.status(500).json({ message: 'Could not load the weekly leaderboard.' });
  }
});

module.exports = router;
