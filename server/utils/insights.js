// Builds the numbers on the admin Analytics page.
const mongoose = require('mongoose');
const { performance } = require('perf_hooks');
const User = require('../models/User');
const JobRun = require('../models/JobRun');
const { DailyActivity, DailyStat, EmailEvent } = require('../models/Insight');
const { dateInIndia, shiftDate } = require('./progress');
const { emailQuota } = require('./mailer');
const traffic = require('./traffic');

const TZ = 'Asia/Kolkata';
const startOfDay = (day) => new Date(`${day}T00:00:00+05:30`);
const dayOf = (field) => ({ $dateToString: { date: field, format: '%Y-%m-%d', timezone: TZ } });
const dayRange = (end, n) => Array.from({ length: n }, (_, i) => shiftDate(end, i - n + 1));

async function trackedSince() {
  const first = await DailyStat.findOne({ tracked: true }).sort({ _id: 1 }).select('_id').lean();
  return first?._id || null;
}

// ---------- estimate for days before tracking began ----------

const estimates = new Map(); // "from|to" -> { at, byDay }

// Members who left a trace that day: joined, posted, or answered something.
// People who only read aren't included, so the real number was higher.
async function estimatedMembers(from, to) {
  const key = `${from}|${to}`;
  const cached = estimates.get(key);
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.byDay;
  const { ReverseAttempt } = require('../models/Reverse');
  const { AptitudeAttempt, AptitudeTestAttempt, AptitudeDailyAttempt } = require('../models/Aptitude');
  const { ForumThread, ForumReply } = require('../models/Forum');
  const { ProjectEvent } = require('../models/Project');
  const range = { $gte: startOfDay(from), $lt: startOfDay(to) };
  const sources = [[User, '_id'], [ReverseAttempt, 'user'], [AptitudeAttempt, 'user'], [AptitudeTestAttempt, 'user'],
    [AptitudeDailyAttempt, 'user'], [ForumThread, 'author'], [ForumReply, 'author'], [ProjectEvent, 'user']];
  const [members, ...rows] = await Promise.all([
    User.find({ role: 'user' }).distinct('_id'),
    ...sources.map(([Model, field]) => Model.aggregate([
      { $match: { createdAt: range } },
      { $group: { _id: { day: dayOf('$createdAt'), user: `$${field}` } } },
    ])),
  ]);
  const known = new Set(members.map(String));
  const byDay = new Map();
  rows.flat().forEach(({ _id }) => {
    if (!known.has(String(_id.user))) return;
    if (!byDay.has(_id.day)) byDay.set(_id.day, new Set());
    byDay.get(_id.day).add(String(_id.user));
  });
  const counts = new Map([...byDay].map(([day, set]) => [day, set.size]));
  estimates.clear();
  estimates.set(key, { at: Date.now(), byDay: counts });
  return counts;
}

// ---------- members ----------

const activeBetween = async (from, to) => (await DailyActivity.distinct('user', { day: { $gte: from, $lte: to } })).length;

async function memberInsights(numDays) {
  const today = dateInIndia();
  const list = dayRange(today, numDays);
  const since = await trackedSince();
  const estimateTo = since || shiftDate(today, 1);
  const [stats, yesterday, signups, total, week, lastWeek, month, lastMonth, estimated] = await Promise.all([
    DailyStat.find({ _id: { $gte: list[0], $lte: today } }).lean(),
    DailyStat.findById(shiftDate(today, -1)).lean(),
    User.aggregate([
      { $match: { role: 'user', createdAt: { $gte: startOfDay(list[0]) } } },
      { $group: { _id: dayOf('$createdAt'), n: { $sum: 1 } } },
    ]),
    User.countDocuments({ role: 'user' }),
    activeBetween(shiftDate(today, -6), today),
    activeBetween(shiftDate(today, -13), shiftDate(today, -7)),
    activeBetween(shiftDate(today, -29), today),
    activeBetween(shiftDate(today, -59), shiftDate(today, -30)),
    list[0] < estimateTo ? estimatedMembers(list[0], estimateTo) : new Map(),
  ]);
  const byDay = new Map(stats.map((s) => [s._id, s]));
  const joined = new Map(signups.map((s) => [s._id, s.n]));
  const hours = Array.from({ length: 24 }, () => 0);
  const sections = {};
  stats.forEach((s) => {
    Object.entries(s.hours || {}).forEach(([h, n]) => { hours[Number(h)] += n; });
    Object.entries(s.sections || {}).forEach(([k, n]) => { sections[k] = (sections[k] || 0) + n; });
  });
  // Compare only when the whole earlier period was being recorded.
  const covers = (day) => Boolean(since) && since <= day;
  return {
    trackedSince: since,
    total,
    today: byDay.get(today)?.members || 0,
    visitorsToday: byDay.get(today)?.visitors || 0,
    yesterday: covers(shiftDate(today, -1)) ? yesterday?.members || 0 : null,
    week,
    lastWeek: covers(shiftDate(today, -13)) ? lastWeek : null,
    month,
    lastMonth: covers(shiftDate(today, -59)) ? lastMonth : null,
    days: list.map((day) => {
      const isEstimate = !since || day < since;
      return {
        day,
        members: isEstimate ? estimated.get(day) || 0 : byDay.get(day)?.members || 0,
        visitors: isEstimate ? null : byDay.get(day)?.visitors || 0,
        signups: joined.get(day) || 0,
        estimated: isEstimate,
      };
    }),
    hours,
    sections: Object.entries(sections).map(([id, views]) => ({ id, views })).sort((a, b) => b.views - a.views).slice(0, 8),
  };
}

const person = (u) => ({ id: String(u._id), name: u.name, username: u.username || '', avatarUrl: u.profileImage?.url || '', department: u.department || '', year: u.yearOfStudy || '' });
const PERSON_FIELDS = 'name username profileImage department yearOfStudy';

async function membersOn(day) {
  const rows = await DailyActivity.find({ day }).sort({ lastAt: -1 }).limit(1000).populate('user', PERSON_FIELDS).lean();
  return rows.filter((r) => r.user).map((r) => ({ ...person(r.user), firstAt: r.firstAt, lastAt: r.lastAt, views: r.views, sections: r.sections }));
}

// Members we have seen before, but not in the last 14 days.
async function membersAway() {
  const rows = await DailyActivity.aggregate([
    { $group: { _id: '$user', lastAt: { $max: '$lastAt' }, day: { $max: '$day' } } },
    { $match: { day: { $lte: shiftDate(dateInIndia(), -14) } } },
    { $sort: { lastAt: -1 } },
    { $limit: 200 },
  ]);
  const users = await User.find({ _id: { $in: rows.map((r) => r._id) } }).select(PERSON_FIELDS).lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  return rows.filter((r) => byId.has(String(r._id))).map((r) => ({ ...person(byId.get(String(r._id))), lastAt: r.lastAt }));
}

// ---------- emails ----------

async function emailInsights(numDays) {
  const today = dateInIndia();
  const list = dayRange(today, numDays);
  const [quota, stats, events] = await Promise.all([
    emailQuota(),
    DailyStat.find({ _id: { $gte: list[0], $lte: today } }).select('emails').lean(),
    EmailEvent.find().sort({ at: -1 }).limit(10).lean(),
  ]);
  const byDay = new Map(stats.map((s) => [s._id, s.emails || {}]));
  const sum = (emails, outcome) => Object.values(emails || {}).reduce((n, k) => n + (k[outcome] || 0), 0);
  const now = byDay.get(today) || {};
  return {
    configured: Boolean(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL),
    quota,
    today: ['codes', 'announcements', 'reminders', 'contact'].map((kind) => ({ kind, sent: now[kind]?.sent || 0, failed: now[kind]?.failed || 0, stopped: now[kind]?.stopped || 0 })),
    days: list.map((day) => ({ day, sent: sum(byDay.get(day), 'sent'), failed: sum(byDay.get(day), 'failed') })),
    events: events.map((e) => ({ id: String(e._id), at: e.at, kind: e.kind, status: e.status, subject: e.subject, count: e.count, reason: e.reason || '' })),
  };
}

// ---------- server ----------

async function databaseHealth() {
  const limitMb = Number(process.env.DB_LIMIT_MB) > 0 ? Number(process.env.DB_LIMIT_MB) : 512;
  try {
    const { db } = mongoose.connection;
    const start = performance.now();
    await db.admin().ping();
    const pingMs = Math.round(performance.now() - start);
    const stats = await db.stats().catch(() => null);
    const sizeMb = stats ? Math.round(((stats.dataSize || 0) + (stats.indexSize || 0)) / 1024 ** 2) : null;
    return { ok: true, pingMs, sizeMb, limitMb, percent: sizeMb === null ? null : Math.round((sizeMb / limitMb) * 100) };
  } catch (error) {
    console.error('Database check failed:', error.message);
    return { ok: false, pingMs: null, sizeMb: null, limitMb, percent: null };
  }
}

/** Turns the measurements into good | warning | critical, with the reasons in words. */
function judge(server, db) {
  const critical = [];
  const warning = [];
  const check = (value, warn, crit, text) => {
    if (value === null || value === undefined) return;
    if (value >= crit) critical.push(text);
    else if (value >= warn) warning.push(text);
  };
  if (!db.ok) critical.push('The database is not answering.');
  // A few requests can't say much about speed or errors.
  if (server.requestsLastHour >= 20) {
    check(server.p95Ms, 1500, 4000, `Slow answers: 1 in 20 takes ${(server.p95Ms / 1000).toFixed(1)} seconds or more.`);
    check(server.errorPercent, 1, 5, `${server.errorPercent}% of requests failed in the last hour.`);
  }
  check(server.memoryPercent, 80, 93, `Memory is ${server.memoryPercent}% full.`);
  check(server.cpuPercent, 70, 90, `The processor is ${server.cpuPercent}% busy.`);
  check(server.delayMs, 300, 1000, `Requests wait ${server.delayMs} ms before the server gets to them.`);
  check(db.percent, 80, 95, `The database is ${db.percent}% full.`);
  return { level: critical.length ? 'critical' : warning.length ? 'warning' : 'good', reasons: [...critical, ...warning] };
}

async function serverInsights() {
  const server = traffic.serverSnapshot();
  const database = await databaseHealth();
  return { ...server, database, status: judge(server, database) };
}

// ---------- scheduled jobs ----------

async function jobInsights() {
  const { enabled: practiceEmailOn } = require('./dailyPractice');
  const { enabled: remindersOn } = require('./practiceReminders');
  const { HackathonSync } = require('../models/Hackathon');
  const { DailyNewsSync } = require('../models/DailyNews');
  const { Project } = require('../models/Project');
  const off = (...names) => names.some((n) => process.env[n] === 'off');
  const [runs, hackathons, news, project] = await Promise.all([
    JobRun.find({ _id: { $in: ['daily-practice', 'section-spotlight', 'aptitude-daily', 'bug-daily', 'hunt-clue'] } }).lean(),
    HackathonSync.findById('external-hackathons').lean(),
    DailyNewsSync.findById('daily-news').lean(),
    Project.findOne({ lastSyncedAt: { $ne: null } }).sort({ lastSyncedAt: -1 }).select('lastSyncedAt').lean(),
  ]);
  const run = (id) => runs.find((r) => r._id === id);
  const failed = (sync) => (sync?.results || []).filter((r) => !r.ok).map((r) => r.source);
  return [
    { id: 'news', on: !off('NEWS_SCHEDULER', 'DAILY_NEWS'), lastRunAt: news?.lastRunAt || null, failed: failed(news) },
    { id: 'hackathons', on: !off('HACKATHON_SYNC'), lastRunAt: hackathons?.lastRunAt || null, failed: failed(hackathons) },
    { id: 'projects', on: !off('PROJECT_SYNC'), lastRunAt: project?.lastSyncedAt || null, failed: [] },
    { id: 'daily-practice', on: practiceEmailOn(), lastRunAt: run('daily-practice')?.lastRunAt || null, sent: run('daily-practice')?.sent ?? null, skipped: run('daily-practice')?.skipped || 0, failed: [] },
    ...['aptitude-daily', 'bug-daily', 'hunt-clue'].map((id) => ({ id, on: remindersOn(), lastRunAt: run(id)?.lastRunAt || null, sent: run(id)?.sent ?? null, failed: [] })),
    // startSectionSpotlight() currently does nothing.
    { id: 'section-spotlight', on: false, lastRunAt: run('section-spotlight')?.lastRunAt || null, sent: run('section-spotlight')?.sent ?? null, failed: [] },
  ];
}

module.exports = { memberInsights, membersOn, membersAway, emailInsights, serverInsights, jobInsights, judge };
