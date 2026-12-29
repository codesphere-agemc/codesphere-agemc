// Per-student totals from Reverse Coding and the Forum, used by badges and
// the leaderboard. Pass userIds to limit to some students (or omit for all).

const mongoose = require('mongoose');
const { ReverseAttempt } = require('../models/Reverse');
const { ForumThread, ForumReply } = require('../models/Forum');

const toIds = (userIds) => (userIds ? userIds.map((id) => new mongoose.Types.ObjectId(String(id))) : null);

/** Map userId → { xp, solved }: best score per challenge, summed. */
async function reverseSummary(userIds) {
  const ids = toIds(userIds);
  const rows = await ReverseAttempt.aggregate([
    { $match: { kind: 'submit', ...(ids ? { user: { $in: ids } } : {}) } },
    {
      $group: {
        _id: { user: '$user', challenge: '$challenge' },
        best: { $max: '$score' },
        solved: { $max: { $cond: [{ $eq: ['$verdict', 'accepted'] }, 1, 0] } },
      },
    },
    { $group: { _id: '$_id.user', xp: { $sum: '$best' }, solved: { $sum: '$solved' } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { xp: r.xp, solved: r.solved }]));
}

/**
 * Map userId → { posts, acceptedAnswers }. An accepted answer counts only
 * when someone else accepted it on their own question (no self-accepts).
 */
async function forumSummary(userIds) {
  const ids = toIds(userIds);
  const byAuthor = ids ? { author: { $in: ids } } : {};
  const [threads, replies, accepted] = await Promise.all([
    ForumThread.aggregate([{ $match: { status: 'visible', ...byAuthor } }, { $group: { _id: '$author', n: { $sum: 1 } } }]),
    ForumReply.aggregate([{ $match: { status: 'visible', ...byAuthor } }, { $group: { _id: '$author', n: { $sum: 1 } } }]),
    ForumThread.aggregate([
      { $match: { status: 'visible', acceptedReply: { $ne: null } } },
      { $lookup: { from: ForumReply.collection.name, localField: 'acceptedReply', foreignField: '_id', as: 'reply' } },
      { $unwind: '$reply' },
      { $match: { 'reply.status': 'visible', $expr: { $ne: ['$reply.author', '$author'] }, ...(ids ? { 'reply.author': { $in: ids } } : {}) } },
      { $group: { _id: '$reply.author', n: { $sum: 1 } } },
    ]),
  ]);

  const map = new Map();
  const add = (rows, key) => rows.forEach((r) => {
    const id = String(r._id);
    map.set(id, { posts: 0, acceptedAnswers: 0, ...map.get(id), [key]: (map.get(id)?.[key] || 0) + r.n });
  });
  add(threads, 'posts');
  add(replies, 'posts');
  add(accepted, 'acceptedAnswers');
  return map;
}

module.exports = { reverseSummary, forumSummary };

/**
 * Map userId → { xp, solved, bestStreak, tests, dailies } from Aptitude.
 * XP = practice XP + bonuses (goals, streaks, mock tests, daily challenges).
 */
async function aptitudeSummary(userIds) {
  const { AptitudeAttempt, AptitudeProgress, AptitudeTestAttempt, AptitudeDailyAttempt } = require('../models/Aptitude');
  const ids = toIds(userIds);
  const match = ids ? { user: { $in: ids } } : {};
  const [attempts, progress, tests, dailies] = await Promise.all([
    AptitudeAttempt.aggregate([
      { $match: match },
      { $group: { _id: { user: '$user', q: '$question' }, xp: { $sum: '$xp' }, solved: { $max: { $cond: ['$correct', 1, 0] } } } },
      { $group: { _id: '$_id.user', xp: { $sum: '$xp' }, solved: { $sum: '$solved' } } },
    ]),
    AptitudeProgress.find(match).select('user bonusXp bestStreak').lean(),
    AptitudeTestAttempt.aggregate([{ $match: { ...match, status: { $ne: 'in-progress' } } }, { $group: { _id: '$user', n: { $sum: 1 } } }]),
    AptitudeDailyAttempt.aggregate([{ $match: { ...match, submittedAt: { $ne: null } } }, { $group: { _id: '$user', n: { $sum: 1 }, perfect: { $sum: { $cond: [{ $eq: ['$correctCount', { $size: '$answers' }] }, 1, 0] } } } }]),
  ]);
  const out = new Map();
  const get = (id) => {
    const key = String(id);
    if (!out.has(key)) out.set(key, { xp: 0, solved: 0, bestStreak: 0, tests: 0, dailies: 0, perfectDailies: 0 });
    return out.get(key);
  };
  attempts.forEach((r) => Object.assign(get(r._id), { xp: get(r._id).xp + r.xp, solved: r.solved }));
  progress.forEach((p) => { const s = get(p.user); s.xp += p.bonusXp || 0; s.bestStreak = p.bestStreak || 0; });
  tests.forEach((r) => { get(r._id).tests = r.n; });
  dailies.forEach((r) => { Object.assign(get(r._id), { dailies: r.n, perfectDailies: r.perfect }); });
  return out;
}

module.exports.aptitudeSummary = aptitudeSummary;

// XP for approved guided projects, by the guided project's level.
const GUIDED_XP = { Beginner: 50, Intermediate: 100, Advanced: 150 };

/**
 * Map userId -> { xp, challengeXp, guidedXp, passed, debugging, systemDesign, guided }
 * from Build Challenges (reviewer-passed) and approved guided projects.
 */
async function projectSummary(userIds) {
  const { BuildSubmission } = require('../models/BuildChallenge');
  const { Project } = require('../models/Project');
  const ids = toIds(userIds);
  const [challenges, guided] = await Promise.all([
    BuildSubmission.aggregate([
      { $match: { status: 'passed', ...(ids ? { user: { $in: ids } } : {}) } },
      { $lookup: { from: 'buildchallenges', localField: 'challenge', foreignField: '_id', as: 'c', pipeline: [{ $project: { type: 1 } }] } },
      { $unwind: '$c' },
      { $group: { _id: { user: '$user', challenge: '$challenge' }, xp: { $max: '$xp' }, type: { $first: '$c.type' } } },
      {
        $group: {
          _id: '$_id.user',
          xp: { $sum: '$xp' },
          passed: { $sum: 1 },
          debugging: { $sum: { $cond: [{ $eq: ['$type', 'debugging'] }, 1, 0] } },
          systemDesign: { $sum: { $cond: [{ $eq: ['$type', 'system-design'] }, 1, 0] } },
        },
      },
    ]),
    Project.aggregate([
      { $match: { status: 'published', guided: { $ne: null }, ...(ids ? { owner: { $in: ids } } : {}) } },
      { $lookup: { from: 'guidedprojects', localField: 'guided', foreignField: '_id', as: 'g', pipeline: [{ $project: { level: 1 } }] } },
      { $unwind: '$g' },
      // Each guided project counts once per student, however many times it is listed.
      { $group: { _id: { owner: '$owner', guided: '$guided' }, level: { $first: '$g.level' } } },
    ]),
  ]);
  const out = new Map();
  const get = (id) => {
    const k = String(id);
    if (!out.has(k)) out.set(k, { xp: 0, challengeXp: 0, guidedXp: 0, passed: 0, debugging: 0, systemDesign: 0, guided: 0 });
    return out.get(k);
  };
  challenges.forEach((r) => Object.assign(get(r._id), { challengeXp: r.xp, passed: r.passed, debugging: r.debugging, systemDesign: r.systemDesign }));
  guided.forEach((r) => { const s = get(r._id.owner); s.guided += 1; s.guidedXp += GUIDED_XP[r.level] || 0; });
  out.forEach((s) => { s.xp = s.challengeXp + s.guidedXp; });
  return out;
}

module.exports.projectSummary = projectSummary;

// The Lost Commit treasure hunt (utils/hunt.js): XP for finishing it.
const HUNT_XP = 50;

/** Map userId -> XP. since/until (exclusive) limit it to a period. */
async function huntXp({ userIds = null, since = null, until = null } = {}) {
  const { HuntProgress } = require('../models/Hunt');
  const ids = toIds(userIds);
  const rows = await HuntProgress.find({
    finishedAt: { $ne: null, ...(since ? { $gte: since } : {}), ...(until ? { $lt: until } : {}) },
    ...(ids ? { user: { $in: ids } } : {}),
  }).select('user').lean();
  return new Map(rows.map((r) => [String(r.user), HUNT_XP]));
}

module.exports.HUNT_XP = HUNT_XP;
module.exports.huntXp = huntXp;
