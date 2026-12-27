const express = require('express');
const User = require('../models/User');
const DebugProgress = require('../models/DebugProgress');
const ChallengeProgress = require('../models/ChallengeProgress');
const UserBadge = require('../models/UserBadge');
const { badgesById, levelFor } = require('../utils/badges');
const { reverseSummary, forumSummary, aptitudeSummary, projectSummary, huntXp } = require('../utils/activity');
const { openSourceXp, openSourceBoard, OS_REPO, XP_PER_MERGED_PR } = require('../utils/openSource');
const { REWARDS, currentSeason, seasonRange, finishedSeasonIds } = require('../utils/seasons');
const { teamMemberIds } = require('../utils/teamMembers');
const SeasonResult = require('../models/SeasonResult');
const RaceAnnouncement = require('../models/RaceAnnouncement');
const { optionalAuth, protect, adminOnly } = require('../middleware/authMiddleware');
const {
  raceAudienceCount, draftAnnouncement, previewEmail, sendRaceAnnouncement, sendWinnersEmail,
} = require('../utils/raceEmails');
const { isEmailConfigured } = require('../utils/newsletter');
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

    const [allUsers, team, debugDocs, challengeDocs, badgeDocs] = await Promise.all([
      User.find({ role: 'user', ...(year ? { yearOfStudy: year } : {}) })
        .select('name username yearOfStudy collegeName createdAt badgeShowcase profileImage')
        .lean(),
      teamMemberIds(),
      DebugProgress.find().select('user completed streak bestStreak lastCompletedDate').lean(),
      ChallengeProgress.find().select('user solved').lean(),
      UserBadge.find().select('user badgeId').lean(),
    ]);
    const users = allUsers.filter((u) => !team.has(String(u._id)));
    const [reverseByUser, forumByUser, aptitudeByUser, projectsByUser, githubByUser, huntByUser] = await Promise.all([
      reverseSummary(), forumSummary(), aptitudeSummary(), projectSummary(),
      openSourceXp().catch(() => new Map()),
      huntXp(),
    ]);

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
          xp: debugXp + challengeXp + (reverseByUser.get(id)?.xp || 0) + (aptitudeByUser.get(id)?.xp || 0) + (projectsByUser.get(id)?.xp || 0)
            + (githubByUser.get(id)?.xp || 0) + (huntByUser.get(id) || 0),
          githubXp: githubByUser.get(id)?.xp || 0,
          mergedPRs: githubByUser.get(id)?.mergedPRs || 0,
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
      onTeam: Boolean(req.user && team.has(String(req.user._id))), // team members aren't ranked
      spotlight,
      signedIn: !isGuest,
    });
  } catch (error) {
    console.error('Leaderboard error:', error);
    return res.status(500).json({ message: 'Could not load the leaderboard.' });
  }
});


// XP earned between `since` and `until` (exclusive; null = up to now) across
// every section: debug arena, challenges, reverse coding, aptitude (with goal
// and streak bonuses), build challenges, guided projects and merged GitHub
// pull requests. Returns { scores, github }: Maps of userId -> XP.
async function periodScores(since, until = null) {
  const { ReverseAttempt } = require('../models/Reverse');
  const { AptitudeAttempt, AptitudeTestAttempt, AptitudeDailyAttempt, AptitudeProgress } = require('../models/Aptitude');
  const { DAILY_GOALS, STREAK_BONUS } = require('./aptitudeRoutes');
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
  const none = () => [];

  const [debugDocs, challengeDocs, reverse, practice, tests, dailies, builds, guided, aptGoals, github, hunt] = await Promise.all([
    DebugProgress.find({ 'completed.completedAt': window }).select('user completed').lean().catch(none),
    ChallengeProgress.find({ 'solved.solvedAt': window }).select('user solved').lean().catch(none),
    // Reverse XP is the best score per challenge, so count only the gain in the window.
    ReverseAttempt.aggregate([
      { $match: { kind: 'submit', createdAt: until ? { $lt: until } : { $exists: true } } },
      { $group: {
        _id: { user: '$user', challenge: '$challenge' },
        before: { $max: { $cond: [{ $lt: ['$createdAt', since] }, '$score', 0] } },
        during: { $max: { $cond: [{ $gte: ['$createdAt', since] }, '$score', 0] } },
      } },
      { $project: { gain: { $max: [0, { $subtract: ['$during', '$before'] }] } } },
      { $group: { _id: '$_id.user', xp: { $sum: '$gain' } } },
    ]).catch(none),
    AptitudeAttempt.aggregate([{ $match: { createdAt: window } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    AptitudeTestAttempt.aggregate([{ $match: { submittedAt: window } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    AptitudeDailyAttempt.aggregate([{ $match: { submittedAt: window } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    BuildSubmission.aggregate([{ $match: { status: 'passed', reviewedAt: window } }, { $group: { _id: '$user', xp: { $sum: '$xp' } } }]).catch(none),
    Project.aggregate([
      { $match: { status: 'published', guided: { $ne: null }, publishedAt: window } },
      { $lookup: { from: 'guidedprojects', localField: 'guided', foreignField: '_id', as: 'g', pipeline: [{ $project: { level: 1 } }] } },
      { $unwind: '$g' },
      { $group: { _id: { owner: '$owner', guided: '$guided' }, level: { $first: '$g.level' } } },
    ]).catch(none),
    AptitudeProgress.find({ 'goalsClaimed.0': { $exists: true } }).select('user goalsClaimed').lean().catch(none),
    openSourceXp({ since, until }).catch(() => new Map()),
    huntXp({ since, until }).catch(() => new Map()),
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

// Ranked rows for a window: students with XP (not the team), most first; ties share a rank.
async function rankedPeriod(since, until = null) {
  const [users, team, { scores, github }] = await Promise.all([
    User.find({ role: 'user' }).select('name username profileImage yearOfStudy').lean(),
    teamMemberIds(),
    periodScores(since, until),
  ]);
  const rows = users
    .filter((u) => !team.has(String(u._id)))
    .map((u) => {
      const id = String(u._id);
      return {
        id,
        name: u.name,
        username: u.username || '',
        avatar: u.profileImage?.url || '',
        year: u.yearOfStudy || '',
        xp: scores.get(id) || 0,
        githubXp: github.get(id) || 0,
      };
    })
    .filter((r) => r.xp > 0)
    .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
  assignRanks(rows, 'xp');
  rows.forEach((r) => { r.rank = r.ranks.xp; delete r.ranks; });
  return rows;
}

const publicRowFor = (req) => {
  const isGuest = !req.user;
  const myId = req.user ? String(req.user._id) : null;
  return (r) => ({ ...r, id: undefined, name: displayName(r.name, isGuest), initials: initials(r.name), isMe: r.id === myId });
};

// GET /api/leaderboard/weekly: XP earned in the last 7 days. Cached for 2 minutes.
const WEEK_MS = 7 * 86400000;
const WEEKLY_CACHE_MS = 2 * 60 * 1000;
let weeklyCache = null;

router.get('/weekly', optionalAuth, async (req, res) => {
  try {
    if (!weeklyCache || Date.now() - weeklyCache.at > WEEKLY_CACHE_MS) {
      const since = new Date(Date.now() - WEEK_MS);
      weeklyCache = { at: Date.now(), since, rows: await rankedPeriod(since) };
    }
    const pub = publicRowFor(req);
    const myId = req.user ? String(req.user._id) : null;
    const { rows, since } = weeklyCache;
    const me = myId ? rows.find((r) => r.id === myId) : null;
    return res.json({ period: 'week', since, total: rows.length, rows: rows.slice(0, 20).map(pub), me: me ? pub(me) : null });
  } catch (error) {
    console.error('Weekly leaderboard error:', error);
    return res.status(500).json({ message: 'Could not load the weekly leaderboard.' });
  }
});

// Half-year race. A finished season's top 3 (ties included) are saved once in
// SeasonResult so later changes can't move them, and get the season badge.
async function freezeSeason(id) {
  const range = seasonRange(id);
  const rows = await rankedPeriod(range.start, range.end);
  const winners = rows.filter((r) => r.rank <= 3).map((r) => ({
    user: r.id, name: r.name, username: r.username, rank: r.rank, xp: r.xp, githubXp: r.githubXp,
  }));
  try {
    await SeasonResult.create({ season: id, start: range.start, end: range.end, winners });
  } catch (error) {
    if (error.code === 11000) return; // another request froze it first
    throw error;
  }
  const badgeFor = new Map(REWARDS.places.map((p) => [p.rank, p.badgeId]));
  for (const winner of winners) {
    const badgeId = badgeFor.get(winner.rank);
    const note = `${range.label}: #${winner.rank} with ${winner.xp} XP`;
    const existing = await UserBadge.findOne({ user: winner.user, badgeId });
    if (existing) {
      existing.note = `${existing.note ? `${existing.note}; ` : ''}${note}`.slice(-200);
      await existing.save();
    } else {
      await UserBadge.create({ user: winner.user, badgeId, note }).catch((e) => { if (e.code !== 11000) throw e; });
    }
  }
  // Tell everyone who won. Not awaited: the board shouldn't wait for email.
  lastWinnersEmail = sendWinnersEmail(id).catch((error) => {
    console.error('Winners email error:', error.message);
    return { sent: 0, attempted: 0, failed: true };
  });
}
let lastWinnersEmail = Promise.resolve(null);

async function pastWinners(now) {
  const finished = finishedSeasonIds(now);
  if (!finished.length) return [];
  const saved = new Set((await SeasonResult.find({ season: { $in: finished } }).select('season').lean()).map((s) => s.season));
  for (const id of finished) {
    if (!saved.has(id)) await freezeSeason(id);
  }
  const results = await SeasonResult.find({ season: { $in: finished } })
    .populate('winners.user', 'name username profileImage')
    .sort({ season: -1 })
    .lean();
  return results;
}

const SEASON_CACHE_MS = 2 * 60 * 1000;
let seasonCache = null;

// GET /api/leaderboard/season: the current half-year race (or the next one,
// before the first starts), the rewards, and past winners.
router.get('/season', optionalAuth, async (req, res) => {
  try {
    const now = new Date();
    const season = currentSeason(now);
    if (!seasonCache || seasonCache.id !== season.id || seasonCache.status !== season.status
      || Date.now() - seasonCache.at > SEASON_CACHE_MS) {
      const [rows, past] = await Promise.all([
        season.status === 'live' ? rankedPeriod(season.start, season.end) : [],
        pastWinners(now),
      ]);
      seasonCache = { at: Date.now(), id: season.id, status: season.status, rows, past };
    }
    const isGuest = !req.user;
    const pub = publicRowFor(req);
    const myId = req.user ? String(req.user._id) : null;
    const { rows, past } = seasonCache;
    const me = myId ? rows.find((r) => r.id === myId) : null;
    return res.json({
      season,
      rewards: REWARDS,
      xpPerMergedPR: XP_PER_MERGED_PR,
      total: rows.length,
      rows: rows.slice(0, MAX_ROWS).map(pub),
      me: me ? pub(me) : null,
      signedIn: !isGuest,
      pastWinners: past.map((result) => ({
        season: result.season,
        label: seasonRange(result.season).label,
        winners: result.winners.map((w) => {
          const name = w.user?.name || w.name;
          return {
            rank: w.rank,
            xp: w.xp,
            name: displayName(name, isGuest),
            initials: initials(name),
            username: w.user?.username || w.username || '',
            avatar: w.user?.profileImage?.url || '',
            isMe: Boolean(myId && w.user && String(w.user._id) === myId),
          };
        }),
      })),
    });
  } catch (error) {
    console.error('Season leaderboard error:', error);
    return res.status(500).json({ message: 'Could not load the half-year race.' });
  }
});

// ----- Admin: "Send race update" -----
const ANNOUNCE_COOLDOWN_MS = 10 * 60 * 1000;
let announcing = false;

async function raceTop(season) {
  if (season.status !== 'live') return [];
  if (seasonCache && seasonCache.id === season.id && seasonCache.status === 'live'
    && Date.now() - seasonCache.at <= SEASON_CACHE_MS) return seasonCache.rows.slice(0, 3);
  return (await rankedPeriod(season.start, season.end)).slice(0, 3);
}

function cleanAnnouncement(body = {}, season) {
  const draft = draftAnnouncement(season);
  return {
    subject: String(body.subject ?? '').trim().slice(0, 150) || draft.subject,
    message: String(body.message ?? '').replace(/\r\n?/g, '\n').trim().slice(0, 2000),
  };
}

async function lastAnnouncement() {
  return RaceAnnouncement.findOne().sort({ createdAt: -1 }).lean();
}

const cooldownLeft = (last) => (last ? Math.max(0, ANNOUNCE_COOLDOWN_MS - (Date.now() - new Date(last.createdAt).getTime())) : 0);

// GET /api/leaderboard/season/announce: what the admin card shows.
router.get('/season/announce', protect, adminOnly, async (req, res) => {
  try {
    const season = currentSeason(new Date());
    const [audience, last] = await Promise.all([raceAudienceCount(), lastAnnouncement()]);
    return res.json({
      season,
      audience,
      draft: draftAnnouncement(season),
      emailConfigured: isEmailConfigured(),
      cooldownMs: cooldownLeft(last),
      lastSent: last ? {
        at: last.createdAt, by: last.sentByName, subject: last.subject, sent: last.sent, attempted: last.attempted,
      } : null,
    });
  } catch (error) {
    console.error('Race announce info error:', error);
    return res.status(500).json({ message: 'Could not load the race update details.' });
  }
});

// POST /api/leaderboard/season/announce/preview { subject, message }: the email as a member sees it.
router.post('/season/announce/preview', protect, adminOnly, async (req, res) => {
  try {
    const season = currentSeason(new Date());
    const { subject, message } = cleanAnnouncement(req.body, season);
    const html = previewEmail({ subject, message, season, top: await raceTop(season), name: req.user.name });
    return res.json({ subject, html });
  } catch (error) {
    console.error('Race announce preview error:', error);
    return res.status(500).json({ message: 'Could not build the preview.' });
  }
});

// POST /api/leaderboard/season/announce { subject, message, sendNotification }:
// emails every member with race emails on. Sent only when the admin presses OK.
router.post('/season/announce', protect, adminOnly, async (req, res) => {
  if (announcing) return res.status(429).json({ message: 'A race update is already being sent.' });
  announcing = true;
  try {
    const last = await lastAnnouncement();
    const wait = cooldownLeft(last);
    if (wait) {
      const minutes = Math.ceil(wait / 60000);
      return res.status(429).json({ message: `A race update was just sent. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.` });
    }
    const season = currentSeason(new Date());
    const { subject, message } = cleanAnnouncement(req.body, season);
    const sendNotification = req.body?.sendNotification === true;
    const emails = await sendRaceAnnouncement({ subject, message, season, top: await raceTop(season), sendNotification });
    if (emails.skipped && !emails.attempted && !isEmailConfigured()) {
      return res.status(503).json({ message: 'Email isn\'t set up on this server (Brevo keys are missing).' });
    }
    if (emails.blocked) return res.status(409).json({ message: emails.message });
    const record = await RaceAnnouncement.create({
      season: season.id,
      subject,
      message,
      sentBy: req.user._id,
      sentByName: req.user.name || '',
      attempted: emails.attempted || 0,
      sent: emails.sent || 0,
      notified: sendNotification,
    });
    return res.json({
      sent: record.sent,
      attempted: record.attempted,
      lastSent: { at: record.createdAt, by: record.sentByName, subject, sent: record.sent, attempted: record.attempted },
      message: `Race update emailed to ${record.sent} of ${record.attempted} member${record.attempted === 1 ? '' : 's'}${sendNotification ? ', and everyone got an in-app notification' : ''}.`,
    });
  } catch (error) {
    console.error('Race announce error:', error);
    return res.status(500).json({ message: 'Could not send the race update.' });
  } finally {
    announcing = false;
  }
});

// GET /api/leaderboard/opensource: pull requests to the CodeSphere repo,
// counted per GitHub author and ranked by XP (60 per merged PR). Authors are
// matched to CodeSphere profiles by their connected GitHub account or the
// GitHub URL on their profile. GitHub data is cached for 10 minutes.
router.get('/opensource', optionalAuth, async (req, res) => {
  try {
    const board = await openSourceBoard();
    const ranked = board.rows.map((r) => ({ ...r }));
    assignRanks(ranked, 'xp');
    ranked.forEach((r) => { r.rank = r.ranks.xp; delete r.ranks; });

    const isGuest = !req.user;
    const myId = req.user ? String(req.user._id) : null;
    const pub = (r) => ({
      ...r,
      id: undefined,
      name: r.onCodeSphere ? displayName(r.name, isGuest) : r.name,
      initials: initials(r.name),
      isMe: Boolean(myId && r.id === myId),
    });
    const me = myId ? ranked.find((r) => r.id === myId) : null;
    return res.json({
      repo: OS_REPO,
      updatedAt: new Date(board.at),
      stale: board.stale,
      xpPerMergedPR: XP_PER_MERGED_PR,
      totals: {
        contributors: ranked.length,
        mergedPRs: ranked.reduce((s, r) => s + r.mergedPRs, 0),
        totalPRs: ranked.reduce((s, r) => s + r.totalPRs, 0),
        commits: ranked.reduce((s, r) => s + r.commits, 0),
        xp: ranked.reduce((s, r) => s + r.xp, 0),
      },
      rows: ranked.slice(0, MAX_ROWS).map(pub),
      me: me ? pub(me) : null,
    });
  } catch (error) {
    console.error('Open source leaderboard error:', error);
    return res.status(502).json({ message: 'Could not load GitHub contributions right now.' });
  }
});

// For tests: rank any window and freeze a season without waiting for the calendar.
router.testHooks = { rankedPeriod, freezeSeason, winnersEmail: () => lastWinnersEmail };

module.exports = router;
module.exports.periodScores = periodScores; // also used by utils/changelog.js
