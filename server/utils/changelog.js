// The 2026 changelog (/2026): what each member did in 2026, and the whole club,
// written as release notes, one release a month. Everything comes from dated
// records, so the numbers stop changing at midnight on 31 December.
const SiteSetting = require('../models/SiteSetting');
const User = require('../models/User');
const UserBadge = require('../models/UserBadge');
const DebugProgress = require('../models/DebugProgress');
const ChallengeProgress = require('../models/ChallengeProgress');
const Attendance = require('../models/Attendance');
const { ReverseAttempt } = require('../models/Reverse');
const { AptitudeAttempt, AptitudeTestAttempt, AptitudeDailyAttempt } = require('../models/Aptitude');
const { ForumThread, ForumReply } = require('../models/Forum');
const { BuildSubmission } = require('../models/BuildChallenge');
const { Project } = require('../models/Project');
const { badgesById, levelFor } = require('./badges');
const { mergedPulls } = require('./openSource');
const { dateInIndia, shiftDate } = require('./progress');

const KEY = 'changelog2026';
const SINCE = new Date('2026-01-01T00:00:00+05:30');
const UNTIL = new Date('2027-01-01T00:00:00+05:30');
const FIRST_DAY = '2026-10-16'; // the site's first day
const LAST_DAY = '2026-12-31';
const CONFIG_MS = 10 * 1000;
const CACHE_MS = 10 * 60 * 1000;
const RETRY_MS = 30 * 1000; // GitHub didn't answer in time: look again soon
const HOUR_NEEDS = 10; // fewer things than this say nothing about a favourite hour

// ---------- on or off ----------

let config = null; // { at, enabled }

async function isEnabled() {
  if (!config || Date.now() - config.at > CONFIG_MS) {
    const doc = await SiteSetting.findOne({ key: KEY }).lean();
    config = { at: Date.now(), enabled: doc?.value?.enabled === true };
  }
  return config.enabled;
}

async function setEnabled(enabled, adminId) {
  await SiteSetting.findOneAndUpdate({ key: KEY }, { $set: { value: { enabled }, updatedBy: adminId } }, { upsert: true });
  config = { at: Date.now(), enabled };
}

// ---------- what happened ----------

// Every dated thing in 2026, for one member (userId) or everyone, as
// { user, kind, at, note?, quiet? }. `quiet` things are counted but aren't
// activity of their own, such as a badge.
async function gather(userId = null) {
  const by = (field) => (userId ? { [field]: userId } : {});
  const window = { $gte: SINCE, $lt: UNTIL };
  const [debug, challenges, reverse, practice, tests, dailies, threads, replies, accepted, attendance, builds, projects, badges, pulls] = await Promise.all([
    DebugProgress.find(by('user')).select('user completed.correct completed.completedAt').lean(),
    ChallengeProgress.find(by('user')).select('user solved.solvedAt').lean(),
    // First time each challenge was solved.
    ReverseAttempt.aggregate([
      { $match: { ...by('user'), kind: 'submit', verdict: 'accepted' } },
      { $group: { _id: { user: '$user', challenge: '$challenge' }, at: { $min: '$createdAt' } } },
    ]),
    AptitudeAttempt.find({ ...by('user'), createdAt: { $lt: UNTIL } }).select('user question correct createdAt').sort({ createdAt: 1 }).lean(),
    AptitudeTestAttempt.find({ ...by('user'), submittedAt: window }).select('user submittedAt').lean(),
    AptitudeDailyAttempt.find({ ...by('user'), submittedAt: window }).select('user submittedAt').lean(),
    ForumThread.find({ ...by('author'), status: 'visible', createdAt: window }).select('author createdAt').lean(),
    ForumReply.find({ ...by('author'), status: 'visible', createdAt: window }).select('author createdAt').lean(),
    // Accepted by the person who asked, not by the one who answered.
    ForumThread.aggregate([
      { $match: { status: 'visible', acceptedReply: { $ne: null } } },
      { $lookup: { from: ForumReply.collection.name, localField: 'acceptedReply', foreignField: '_id', as: 'reply' } },
      { $unwind: '$reply' },
      { $match: { 'reply.status': 'visible', $expr: { $ne: ['$reply.author', '$author'] }, ...by('reply.author') } },
      { $project: { user: '$reply.author', at: '$reply.createdAt' } },
    ]),
    Attendance.find({ ...by('user'), status: 'present' }).select('user event').populate('event', 'title date').lean(),
    BuildSubmission.find({ ...by('user'), status: 'passed', reviewedAt: window }).select('user reviewedAt').lean(),
    Project.find({ ...by('owner'), status: 'published', publishedAt: window }).select('owner publishedAt').lean(),
    UserBadge.find({ ...by('user'), earnedAt: window }).select('user badgeId earnedAt').lean(),
    mergedPulls(),
  ]);

  const items = [];
  const add = (user, kind, at, extra) => {
    const time = at ? new Date(at) : null;
    if (time && time >= SINCE && time < UNTIL) items.push({ user: user ? String(user) : '', kind, at: time, ...extra });
  };
  debug.forEach((d) => (d.completed || []).forEach((e) => add(d.user, e.correct ? 'bugs' : 'missed', e.completedAt)));
  challenges.forEach((d) => (d.solved || []).forEach((e) => add(d.user, 'challenges', e.solvedAt)));
  reverse.forEach((r) => add(r._id.user, 'reverse', r.at));
  const known = new Set();
  practice.forEach((a) => {
    add(a.user, 'answered', a.createdAt);
    const key = `${a.user}:${a.question}`;
    if (!a.correct || known.has(key)) return;
    known.add(key); // a question counts once, the first time it is right
    add(a.user, 'aptitude', a.createdAt, { quiet: true });
  });
  tests.forEach((t) => add(t.user, 'tests', t.submittedAt));
  dailies.forEach((t) => add(t.user, 'dailies', t.submittedAt));
  [...threads, ...replies].forEach((p) => add(p.author, 'posts', p.createdAt));
  accepted.forEach((a) => add(a.user, 'answers', a.at, { quiet: true }));
  attendance.forEach((a) => { if (a.event) add(a.user, 'events', a.event.date, { note: a.event.title }); });
  builds.forEach((b) => add(b.user, 'builds', b.reviewedAt));
  projects.forEach((p) => add(p.owner, 'projects', p.publishedAt));
  badges.forEach((b) => { if (badgesById.has(b.badgeId)) add(b.user, 'badges', b.earnedAt, { quiet: true, note: badgesById.get(b.badgeId).name }); });
  pulls.list.forEach((p) => { if (!userId || p.user === String(userId)) add(p.user, 'pulls', p.at); });
  return { items, complete: pulls.ready };
}

const hourInIndia = (date) => (date.getUTCHours() + (date.getUTCMinutes() + 30 >= 60 ? 6 : 5)) % 24;

// Totals, months and days, from the list above.
function summarise(items) {
  const totals = {};
  const months = {};
  const days = {};
  const hours = Array(24).fill(0);
  const notes = { events: [], badges: [] };
  [...items].sort((a, b) => a.at - b.at).forEach((item) => {
    const day = dateInIndia(item.at);
    const month = day.slice(0, 7);
    months[month] ||= {};
    totals[item.kind] = (totals[item.kind] || 0) + 1;
    months[month][item.kind] = (months[month][item.kind] || 0) + 1;
    if (item.note && !notes[item.kind].includes(item.note)) notes[item.kind].push(item.note);
    if (item.quiet) return;
    days[day] = (days[day] || 0) + 1;
    // An event's or a review's time isn't when the member was at the keyboard.
    if (!['events', 'builds', 'projects', 'pulls'].includes(item.kind)) hours[hourInIndia(item.at)] += 1;
  });

  let run = 0;
  let bestRun = 0;
  const active = Object.keys(days).sort();
  active.forEach((day, i) => {
    run = i && shiftDate(active[i - 1], 1) === day ? run + 1 : 1;
    bestRun = Math.max(bestRun, run);
  });
  const busiest = active.reduce((best, day) => (!best || days[day] > days[best] ? day : best), null);
  const most = Math.max(...hours);
  return {
    totals,
    months: Object.keys(months).sort().map((month) => ({ month, counts: months[month] })),
    days,
    activeDays: active.length,
    bestRun,
    busiest: busiest ? { day: busiest, count: days[busiest] } : null,
    hour: hours.reduce((sum, n) => sum + n, 0) >= HOUR_NEEDS ? hours.indexOf(most) : null,
    ...notes,
  };
}

// ---------- for the page ----------

// A value kept for a while, worked out once however many people ask together.
function keep(load) {
  let saved = null; // { until, value }
  let waiting = null;
  return () => {
    if (saved && Date.now() < saved.until) return Promise.resolve(saved.value);
    waiting ||= load().then(({ value, complete }) => {
      saved = { until: Date.now() + (complete ? CACHE_MS : RETRY_MS), value };
      return value;
    }).finally(() => { waiting = null; });
    return waiting;
  };
}

const xpByMember = keep(async () => {
  const { periodScores } = require('../routes/leaderboardRoutes');
  const [{ scores }, pulls] = await Promise.all([periodScores(SINCE, UNTIL), mergedPulls()]);
  return { value: scores, complete: pulls.ready };
});

const club = keep(async () => {
  const [{ items, complete }, joined, scores] = await Promise.all([
    gather(),
    User.find({ role: 'user', createdAt: { $not: { $gte: UNTIL } } }).select('createdAt').lean(),
    xpByMember(),
  ]);
  const summary = summarise(items);
  // New members are a line of their own in each month.
  joined.forEach((u) => {
    if (!u.createdAt) return;
    const month = dateInIndia(new Date(u.createdAt)).slice(0, 7);
    let entry = summary.months.find((m) => m.month === month);
    if (!entry) { entry = { month, counts: {} }; summary.months.push(entry); }
    entry.counts.joined = (entry.counts.joined || 0) + 1;
  });
  summary.months.sort((a, b) => a.month.localeCompare(b.month));
  return {
    value: {
      ...summary,
      badges: [], // how many, not which
      members: joined.length,
      xp: [...scores.values()].reduce((sum, xp) => sum + xp, 0),
    },
    complete,
  };
});

async function member(user) {
  const [{ items }, scores] = await Promise.all([gather(user._id), xpByMember()]);
  const xp = scores.get(String(user._id)) || 0;
  const level = levelFor(xp);
  return { ...summarise(items), name: user.name, joinedAt: user.createdAt || null, xp, level: level.index ? level.name : null };
}

/** Everything /2026 shows. `mine` is missing for guests and admin accounts. */
async function changelog(user) {
  const isMember = user?.role === 'user';
  const [all, mine] = await Promise.all([club(), isMember ? member(user) : null]);
  return { firstDay: FIRST_DAY, lastDay: LAST_DAY, final: Date.now() >= UNTIL.getTime(), today: dateInIndia(), club: all, mine };
}

module.exports = { isEnabled, setEnabled, changelog, summarise };
