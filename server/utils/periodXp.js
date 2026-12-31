// Every member's XP, for all time or for a period: the boards, levels, badges,
// the half-year race and birthdays all use this, so they always agree.
//
// XP is added up per day (midnight to midnight, India time) across every section,
// and each day goes through the daily limit (utils/xpLimit.js). GitHub XP is
// kept apart: it isn't limited and doesn't use up the limit.
//
// When an admin marks a day of too fast answers as suspicious (utils/fastAnswers.js),
// that section's XP from that day is left out before the limit, so the member's other
// sections then count as if it had never been earned.
const mongoose = require('mongoose');
const AnswerReview = require('../models/AnswerReview');
const DebugProgress = require('../models/DebugProgress');
const ChallengeProgress = require('../models/ChallengeProgress');
const { GUIDED_XP, HUNT_XP } = require('./activity');
const { openSourceXp } = require('./openSource');
const { BUGS } = require('../data/debugBugs');
const { dateInIndia, shiftDate, midnight, debugXpTotal, challengeXpTotal } = require('./progress');
const { DAILY_LIMIT, countedXp, countedSections } = require('./xpLimit');

const bugLevels = new Map(BUGS.map((bug) => [bug.id, bug.level]));
const levelOf = (bugId) => bugLevels.get(bugId);

const SECTIONS = ['debug', 'challenge', 'reverse', 'aptitude', 'project', 'hunt'];
const noSections = () => Object.fromEntries(SECTIONS.map((key) => [key, 0]));
/** What a member without any XP has. */
const NO_XP = Object.freeze({ xp: 0, earned: 0, github: 0, mergedPRs: 0, sections: Object.freeze(noSections()) });

const UNDATED = ''; // XP from records without a date
const dayOf = (date) => (date ? dateInIndia(new Date(date)) : UNDATED);
const dayField = (field) => ({ $dateToString: { date: `$${field}`, format: '%Y-%m-%d', timezone: 'Asia/Kolkata', onNull: UNDATED } });

/**
 * Map userId -> { xp, earned, sections, github, mergedPRs }.
 *   xp        XP that counts, without GitHub
 *   earned    the same before the daily limit
 *   sections  xp by section (they add up to xp)
 *   github    XP from merged pull requests
 * since/until (exclusive) limit it to a period, in whole days: the day `since`
 * falls on is counted from its midnight. userIds limits it to some members.
 *
 * In a period, a part that fails to load counts as nothing, unless strict is set:
 * then it throws (for XP that is saved for good). For all time only GitHub may
 * be missing.
 */
async function memberXp({ since = null, until = null, userIds = null, strict = false } = {}) {
  const { ReverseAttempt } = require('../models/Reverse');
  const { AptitudeAttempt, AptitudeTestAttempt, AptitudeDailyAttempt, AptitudeProgress } = require('../models/Aptitude');
  const { DAILY_GOALS, STREAK_BONUS } = require('../routes/aptitudeRoutes');
  const { BuildSubmission } = require('../models/BuildChallenge');
  const { Project } = require('../models/Project');
  const { HuntProgress } = require('../models/Hunt');
  const goalXp = new Map(DAILY_GOALS.map((g) => [g.key, g.xp]));

  const allTime = !since && !until;
  const sinceDay = since ? dateInIndia(since) : null;
  const untilDay = until ? dateInIndia(until) : null;
  const inPeriod = (day) => (day === UNDATED ? allTime : (!sinceDay || day >= sinceDay) && (!untilDay || day < untilDay));
  const window = { ...(since ? { $gte: midnight(sinceDay) } : {}), ...(until ? { $lt: midnight(untilDay) } : {}) };
  const when = (field) => (allTime ? {} : { [field]: window });

  const none = (error) => { if (strict || allTime) throw error; return []; };
  const ids = userIds?.map((id) => new mongoose.Types.ObjectId(String(id)));
  const mine = ids ? { user: { $in: ids } } : {};
  const perDay = (Model, field, match = {}) => Model.aggregate([
    { $match: { ...mine, xp: { $gt: 0 }, ...match, ...when(field) } },
    { $group: { _id: { user: '$user', day: dayField(field) }, xp: { $sum: '$xp' } } },
  ]).catch(none);

  const [debugDocs, challengeDocs, reverse, practice, tests, dailies, aptitude, builds, guided, hunts, reviews, github] = await Promise.all([
    DebugProgress.find({ ...mine, ...when('completed.completedAt') }).select('user completed').lean().catch(none),
    ChallengeProgress.find({ ...mine, ...when('solved.solvedAt') }).select('user solved').lean().catch(none),
    // The best score of each day. Days before the period are needed too, to know
    // how much of a score is new.
    ReverseAttempt.aggregate([
      { $match: { ...mine, kind: 'submit', score: { $gt: 0 }, ...(until ? { createdAt: { $lt: window.$lt } } : {}) } },
      { $group: { _id: { user: '$user', challenge: '$challenge', day: dayField('createdAt') }, best: { $max: '$score' } } },
      { $sort: { '_id.day': 1 } },
    ]).catch(none),
    perDay(AptitudeAttempt, 'createdAt'),
    perDay(AptitudeTestAttempt, 'submittedAt'),
    perDay(AptitudeDailyAttempt, 'submittedAt'),
    AptitudeProgress.find({ ...mine, ...(allTime ? {} : { 'goalsClaimed.0': { $exists: true } }) }).select('user goalsClaimed bonusXp').lean().catch(none),
    // Projects count on the day they were submitted, however long the review takes.
    BuildSubmission.aggregate([
      { $match: { ...mine, status: 'passed', xp: { $gt: 0 } } },
      { $project: { user: 1, xp: 1, at: { $ifNull: ['$submittedAt', '$reviewedAt'] } } },
      { $match: when('at') },
      { $group: { _id: { user: '$user', day: dayField('at') }, xp: { $sum: '$xp' } } },
    ]).catch(none),
    // Each guided project counts once, on its first such day. xpAt is that day, fixed
    // at the first approval; projects approved before xpAt existed are worked out the same way.
    Project.aggregate([
      { $match: { ...(ids ? { owner: { $in: ids } } : {}), status: 'published', guided: { $ne: null } } },
      { $group: { _id: { owner: '$owner', guided: '$guided' }, at: { $min: { $ifNull: ['$xpAt', { $min: ['$submittedAt', '$publishedAt'] }] } } } },
      { $lookup: { from: 'guidedprojects', localField: '_id.guided', foreignField: '_id', as: 'g', pipeline: [{ $project: { level: 1 } }] } },
      { $unwind: '$g' },
    ]).catch(none),
    HuntProgress.find({ ...mine, finishedAt: allTime ? { $ne: null } : window }).select('user finishedAt').lean().catch(none),
    AnswerReview.find({ ...mine, 'removed.0': { $exists: true } }).select('user day removed').lean().catch(none),
    openSourceXp({ since: since && midnight(sinceDay), until: until && midnight(untilDay), userIds }).catch((error) => { if (strict) throw error; return new Map(); }),
  ]);

  const removed = new Set(reviews.flatMap((r) => r.removed.map((section) => `${r.user} ${r.day} ${section}`)));
  const days = new Map(); // user -> day -> section -> XP
  const add = (userId, section, day, xp) => {
    if (!xp || !inPeriod(day)) return;
    const id = String(userId);
    if (removed.has(`${id} ${day} ${section}`)) return;
    if (!days.has(id)) days.set(id, new Map());
    const mineByDay = days.get(id);
    if (!mineByDay.has(day)) mineByDay.set(day, {});
    const sections = mineByDay.get(day);
    sections[section] = (sections[section] || 0) + xp;
  };

  debugDocs.forEach((d) => (d.completed || []).forEach((e) => add(d.user, 'debug', dayOf(e.completedAt) || e.date || UNDATED, debugXpTotal({ completed: [e] }, levelOf))));
  challengeDocs.forEach((d) => (d.solved || []).forEach((e) => add(d.user, 'challenge', dayOf(e.solvedAt), challengeXpTotal({ solved: [e] }))));
  // Reverse Coding pays for the best score, so a day earns what it added to it.
  const bestScore = new Map();
  reverse.forEach(({ _id: { user, challenge, day }, best }) => {
    const key = `${user}:${challenge}`;
    const before = bestScore.get(key) || 0;
    if (best <= before) return;
    bestScore.set(key, best);
    add(user, 'reverse', day, best - before);
  });
  practice.forEach((r) => add(r._id.user, 'aptitude', r._id.day, r.xp));
  // Tests, daily challenges, goals and streaks are also summed in bonusXp. Whatever
  // is in there without a dated record can't be given to a day, so it is kept as it is.
  const datedBonus = new Map();
  const addBonus = (userId, day, xp) => {
    add(userId, 'aptitude', day, xp);
    datedBonus.set(String(userId), (datedBonus.get(String(userId)) || 0) + xp);
  };
  [...tests, ...dailies].forEach((r) => addBonus(r._id.user, r._id.day, r.xp));
  // Goal keys look like 2026-11-30:answered5, so the day is in the key.
  aptitude.forEach((p) => (p.goalsClaimed || []).forEach((key) => {
    const [day, goal] = String(key).split(':');
    if (goal) addBonus(p.user, day, goal.startsWith('streak') ? STREAK_BONUS.xp : goalXp.get(goal) || 0);
  }));
  const undatedBonus = new Map();
  if (allTime) aptitude.forEach((p) => undatedBonus.set(String(p.user), (p.bonusXp || 0) - (datedBonus.get(String(p.user)) || 0)));
  builds.forEach((r) => add(r._id.user, 'project', r._id.day, r.xp));
  guided.forEach((r) => add(r._id.owner, 'project', dayOf(r.at), GUIDED_XP[r.g.level] || 0));
  hunts.forEach((r) => add(r.user, 'hunt', dayOf(r.finishedAt), HUNT_XP));

  const result = new Map();
  for (const id of new Set([...days.keys(), ...undatedBonus.keys(), ...github.keys()])) {
    const sections = noSections();
    let earned = 0;
    (days.get(id) || new Map()).forEach((daySections, day) => {
      earned += Object.values(daySections).reduce((sum, xp) => sum + xp, 0);
      const counted = day === UNDATED ? daySections : countedSections(daySections);
      Object.entries(counted).forEach(([key, xp]) => { sections[key] += xp; });
    });
    const undated = undatedBonus.get(id) || 0;
    sections.aptitude = Math.max(0, sections.aptitude + undated);
    result.set(id, {
      xp: Object.values(sections).reduce((sum, xp) => sum + xp, 0),
      earned: Math.max(0, earned + undated),
      sections,
      github: github.get(id)?.xp || 0,
      mergedPRs: github.get(id)?.mergedPRs || 0,
    });
  }
  return result;
}

/** One member's XP (see memberXp). */
const xpOf = async (userId, options) => (await memberXp({ ...options, userIds: [userId] })).get(String(userId)) || NO_XP;

/**
 * XP in a period, GitHub included: { scores, github }, both Maps of userId -> XP.
 */
async function periodScores(since, until = null, userIds = null, { strict = false } = {}) {
  const scores = new Map();
  const github = new Map();
  (await memberXp({ since, until, userIds, strict })).forEach((member, id) => {
    if (member.xp + member.github) scores.set(id, member.xp + member.github);
    if (member.github) github.set(id, member.github);
  });
  return { scores, github };
}

/** A member's day so far, for the "today's XP" bar: { earned, counted, limit }. */
async function dayXp(userId, day = dateInIndia()) {
  const { earned } = await xpOf(userId, { since: midnight(day), until: midnight(shiftDate(day, 1)), strict: true });
  return { earned, counted: countedXp(earned), limit: DAILY_LIMIT };
}

/** Whether an admin removed a section's XP for a day. */
const isRemoved = async (userId, section, day) => Boolean(await AnswerReview.exists({ user: userId, day, removed: section }));

/**
 * What XP just earned today in a section really added: { earned, xp, day }, with
 * removed: true if an admin removed that section's XP for the day. Call it once the XP
 * is saved. For XP that counts on an earlier day, pass that day. null if it can't be worked out, or for nothing earned; it never throws,
 * so it can't break the answer it's sent with.
 */
async function xpGain(userId, section, earned, onDay = dateInIndia()) {
  if (!earned) return null;
  try {
    const [day, removed] = await Promise.all([dayXp(userId, onDay), isRemoved(userId, section, onDay)]);
    if (removed) return { earned, xp: 0, removed, day };
    return { earned, xp: day.counted - countedXp(Math.max(0, day.earned - earned)), day };
  } catch (error) {
    console.error('XP gain error:', error.message);
    return null;
  }
}

module.exports = { NO_XP, memberXp, xpOf, periodScores, dayXp, isRemoved, xpGain };
