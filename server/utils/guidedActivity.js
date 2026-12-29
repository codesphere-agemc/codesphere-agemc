// Who is building which guided project.
// "Working" = started, not finished, and made progress in the last 30 days.
const User = require('../models/User');
const { GuidedProject, GuidedProgress } = require('../models/Project');

const ACTIVE_DAYS = 30;
const FACES = 3;
const PAGE_SIZE = 12;

const activeSince = () => new Date(Date.now() - ACTIVE_DAYS * 86400000);
const workingFilter = () => ({ completedAt: null, updatedAt: { $gte: activeSince() } });
const initials = (name = '') => name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const person = (u) => ({ id: String(u._id), name: u.name, username: u.username || '', initials: initials(u.name), avatarUrl: u.profileImage?.url || '' });

// Map of guided project id -> { working, finished, started, faces }.
// Faces are only filled in for signed-in members, and never include hidden students.
async function activityFor(guidedIds, viewer) {
  const isFinished = { $ne: [{ $ifNull: ['$completedAt', null] }, null] };
  const [counts, recent] = await Promise.all([
    GuidedProgress.aggregate([
      { $match: { guided: { $in: guidedIds } } },
      {
        $group: {
          _id: '$guided',
          started: { $sum: 1 },
          finished: { $sum: { $cond: [isFinished, 1, 0] } },
          working: { $sum: { $cond: [{ $and: [{ $not: [isFinished] }, { $gte: ['$updatedAt', activeSince()] }] }, 1, 0] } },
        },
      },
    ]),
    viewer ? GuidedProgress.aggregate([
      { $match: { guided: { $in: guidedIds }, hidden: { $ne: true }, ...workingFilter() } },
      { $sort: { updatedAt: -1, _id: 1 } },
      { $group: { _id: '$guided', users: { $push: '$user' } } },
      { $project: { users: { $slice: ['$users', FACES] } } },
    ]) : [],
  ]);
  const users = recent.length
    ? await User.find({ _id: { $in: recent.flatMap((r) => r.users) } }).select('name username profileImage').lean()
    : [];
  const userById = new Map(users.map((u) => [String(u._id), person(u)]));
  const facesById = new Map(recent.map((r) => [String(r._id), r.users.map((id) => userById.get(String(id))).filter(Boolean)]));
  const countsById = new Map(counts.map((c) => [String(c._id), c]));
  return new Map(guidedIds.map((id) => {
    const key = String(id);
    const c = countsById.get(key);
    return [key, { working: c?.working || 0, finished: c?.finished || 0, started: c?.started || 0, faces: facesById.get(key) || [] }];
  }));
}

// Totals for the whole section. Each student counts once, however many projects they build.
async function activitySummary() {
  const published = await GuidedProject.distinct('_id', { status: 'published' });
  const filter = { guided: { $in: published }, ...workingFilter() };
  const [people, projects] = await Promise.all([
    GuidedProgress.distinct('user', filter),
    GuidedProgress.distinct('guided', filter),
  ]);
  return { people: people.length, projects: projects.length };
}

// One page of the students on a project, most recently active first.
async function listBuilders(guided, { finished, page, viewer }) {
  const rows = await GuidedProgress.aggregate([
    { $match: { guided: guided._id, hidden: { $ne: true }, ...(finished ? { completedAt: { $ne: null } } : workingFilter()) } },
    { $sort: finished ? { completedAt: -1, _id: 1 } : { updatedAt: -1, _id: 1 } },
    {
      $lookup: {
        from: User.collection.name,
        localField: 'user',
        foreignField: '_id',
        pipeline: [{ $project: { name: 1, username: 1, profileImage: 1, department: 1, yearOfStudy: 1 } }],
        as: 'user',
      },
    },
    { $unwind: '$user' },
    { $skip: (page - 1) * PAGE_SIZE },
    { $limit: PAGE_SIZE + 1 },
  ]);
  const total = guided.milestones.reduce((n, m) => n + m.tasks.length, 0);
  return {
    items: rows.slice(0, PAGE_SIZE).map((r) => {
      const done = new Set(r.done);
      const next = guided.milestones.findIndex((m, mi) => m.tasks.some((_, ti) => !done.has(`${mi}:${ti}`)));
      return {
        ...person(r.user),
        department: r.user.department || '',
        year: r.user.yearOfStudy || '',
        isMe: String(r.user._id) === String(viewer._id),
        milestone: next === -1 ? guided.milestones.length : next + 1,
        percent: Math.min(100, Math.round((done.size / Math.max(1, total)) * 100)),
        lastActiveAt: r.updatedAt,
        completedAt: r.completedAt || null,
      };
    }),
    hasMore: rows.length > PAGE_SIZE,
  };
}

module.exports = { activityFor, activitySummary, listBuilders, ACTIVE_DAYS };
