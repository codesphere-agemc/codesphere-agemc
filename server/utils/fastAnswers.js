// Right answers that came in faster than anyone could read the question, grouped by
// member and day for an admin to look at (/admin/fast-answers). A flag is a reason to
// look, not proof: nothing is blocked. If the admin marks the day as suspicious, the
// flagged section's XP from that day stops counting (utils/periodXp.js) until it's undone.
//
// Only the server's own times are used. The seconds a browser sends can be made up, but
// nobody can have spent longer on a question than the time since their previous answer.
//
// Left out: the daily bug (one a day) and the Playground challenges (8 in all).
const mongoose = require('mongoose');
const AnswerReview = require('../models/AnswerReview');
const JobRun = require('../models/JobRun');
const User = require('../models/User');
const { AptitudeQuestion, AptitudeAttempt, AptitudeTest, AptitudeTestAttempt, AptitudeDailyAttempt } = require('../models/Aptitude');
const { ReverseAttempt, ReverseChallenge } = require('../models/Reverse');
const { dateInIndia, shiftDate, midnight } = require('./progress');
const { adminIds } = require('./accounts');
const { recountBirthday } = require('./birthday');
const { notify } = require('./notify');
const { teamMemberIds } = require('./teamMembers');

// "Expected" is the time set on each question or puzzle.
const RULES = {
  right: 0.8, // someone guessing quickly gets far fewer than this right
  breakMs: 10 * 60 * 1000, // after a longer gap there is no telling when a question was opened
  quick: { share: 0.15, seconds: 5, answers: 10 }, // 10 answers, each in 15% of the expected time (or 5 s)
  pace: { share: 0.35, answers: 40 }, // 40 answers that together took 35% of it
  sitting: { share: 0.2, answers: 5 }, // a mock test or daily challenge done in 20% of it
  code: { share: 0.1, answers: 3 }, // 3 Reverse Coding puzzles, each in 10% of it
};
const SAMPLES = 8;

// The leaderboard section each kind of flag belongs to.
const SECTION = { quick: 'aptitude', pace: 'aptitude', test: 'aptitude', daily: 'aptitude', code: 'reverse' };
const sectionsOf = (flags) => [...new Set(flags.map((f) => SECTION[f.kind]))];

const sum = (list, value) => list.reduce((total, x) => total + value(x), 0);
const mostlyRight = (list) => list.length > 0 && list.filter((x) => x.correct).length / list.length >= RULES.right;
const evidence = (kind, list, extra) => ({
  kind,
  answers: list.length,
  right: list.filter((x) => x.correct).length,
  took: Math.round(sum(list, (x) => x.took)),
  expected: Math.round(sum(list, (x) => x.expected)),
  ...extra,
});

/**
 * Practice. rows: one member's answers in time order, [{ at, question, expected, correct, judge }].
 * judge is false for an answer that only moves the clock on. Returns the flags for
 * each day: Map day -> [evidence].
 */
function practiceFlags(rows) {
  const byDay = new Map();
  rows.forEach((row, i) => {
    const gap = i ? row.at - rows[i - 1].at : Infinity;
    if (!row.judge || !row.expected || gap > RULES.breakMs) return;
    const day = dateInIndia(row.at);
    byDay.set(day, [...(byDay.get(day) || []), { ...row, took: gap / 1000 }]);
  });
  const flags = new Map();
  byDay.forEach((list, day) => {
    const { quick, pace } = RULES;
    const fast = list.filter((x) => x.took < Math.max(quick.seconds, x.expected * quick.share));
    const found = [];
    if (fast.filter((x) => x.correct).length >= quick.answers && mostlyRight(fast)) {
      const samples = fast.filter((x) => x.correct).sort((a, b) => a.took / a.expected - b.took / b.expected).slice(0, SAMPLES);
      found.push(evidence('quick', fast, { samples: samples.map((x) => ({ question: x.question, took: Math.round(x.took * 10) / 10, expected: x.expected })) }));
    }
    if (list.length >= pace.answers && mostlyRight(list) && sum(list, (x) => x.took) < sum(list, (x) => x.expected) * pace.share) {
      found.push(evidence('pace', list));
    }
    if (found.length) flags.set(day, found);
  });
  return flags;
}

/** A mock test or daily challenge: answers [{ expected, correct }], and the seconds it took. */
function sittingFlag(kind, answers, took, extra) {
  const known = answers.filter((x) => x.expected);
  if (known.length < RULES.sitting.answers || !mostlyRight(known)) return null;
  const expected = sum(known, (x) => x.expected);
  return took < expected * RULES.sitting.share ? { ...evidence(kind, known.map((x) => ({ ...x, took: 0 }))), took: Math.round(took), ...extra } : null;
}

/** Reverse Coding. rows: one member's runs and submits in time order, [{ at, challenge, expected, accepted }]. */
function codeFlags(rows) {
  const solved = new Set();
  const byDay = new Map();
  rows.forEach((row, i) => {
    if (!row.accepted || solved.has(row.challenge)) return;
    solved.add(row.challenge);
    // The clock starts at the last thing done on another puzzle.
    let before = i - 1;
    while (before >= 0 && rows[before].challenge === row.challenge) before -= 1;
    if (before < 0 || !row.expected) return;
    const took = (row.at - rows[before].at) / 1000;
    if (took >= row.expected * RULES.code.share) return;
    const day = dateInIndia(row.at);
    byDay.set(day, [...(byDay.get(day) || []), { ...row, correct: true, took }]);
  });
  return new Map([...byDay].filter(([, list]) => list.length >= RULES.code.answers).map(([day, list]) => [day, [evidence('code', list)]]));
}

const groupBy = (rows, key) => {
  const map = new Map();
  rows.forEach((row) => { const k = key(row); if (!map.has(k)) map.set(k, []); map.get(k).push(row); });
  return map;
};

/** Every flagged day from sinceDay to untilDay (both included): [{ user, day, flags }]. userId limits it to one member. */
async function findFlags(sinceDay, untilDay, userId = null) {
  const since = midnight(sinceDay);
  const until = midnight(shiftDate(untilDay, 1));
  const window = { $gte: since, $lt: until };
  const mine = userId ? { user: new mongoose.Types.ObjectId(String(userId)) } : {};

  // Only members with enough right answers in a day are worth a closer look.
  const [busy, coders, tests, dailies] = await Promise.all([
    AptitudeAttempt.aggregate([
      { $match: { ...mine, mode: 'practice', xp: { $gt: 0 }, createdAt: window } },
      { $group: { _id: { user: '$user', day: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } } }, n: { $sum: 1 } } },
      { $match: { n: { $gte: RULES.quick.answers } } },
      { $group: { _id: '$_id.user' } },
    ]),
    ReverseAttempt.aggregate([
      { $match: { ...mine, kind: 'submit', verdict: 'accepted', createdAt: window } },
      { $group: { _id: '$user', n: { $sum: 1 } } },
      { $match: { n: { $gte: RULES.code.answers } } },
    ]),
    // First sittings only: after that the answers have been shown.
    AptitudeTestAttempt.find({ ...mine, number: 1, xp: { $gt: 0 }, submittedAt: window }).select('user test startedAt submittedAt items.question items.selected items.correct').lean(),
    AptitudeDailyAttempt.find({ ...mine, xp: { $gt: 0 }, submittedAt: window }).select('user startedAt submittedAt answers').lean(),
  ]);
  const attempts = busy.length
    ? await AptitudeAttempt.find({ user: { $in: busy.map((r) => r._id) }, createdAt: { $lt: until } }).select('user question correct xp mode createdAt').sort({ createdAt: 1, _id: 1 }).lean()
    : [];
  const runs = coders.length
    ? await ReverseAttempt.find({ user: { $in: coders.map((r) => r._id) }, createdAt: { $lt: until } }).select('user challenge kind verdict createdAt').sort({ createdAt: 1, _id: 1 }).lean()
    : [];

  const asked = new Set();
  attempts.forEach((a) => { if (a.createdAt >= since) asked.add(String(a.question)); });
  tests.forEach((t) => t.items.forEach((x) => asked.add(String(x.question))));
  dailies.forEach((d) => d.answers.forEach((x) => asked.add(String(x.question))));
  const [questions, titles, puzzles] = await Promise.all([
    AptitudeQuestion.find({ _id: { $in: [...asked] } }).select('code estimatedSeconds').lean(),
    AptitudeTest.find({ _id: { $in: tests.map((t) => t.test) } }).select('title').lean(),
    ReverseChallenge.find({ _id: { $in: runs.map((r) => r.challenge) } }).select('estMinutes').lean(),
  ]);
  const questionById = new Map(questions.map((q) => [String(q._id), q]));
  const titleById = new Map(titles.map((t) => [String(t._id), t.title]));
  const minutesById = new Map(puzzles.map((p) => [String(p._id), p.estMinutes || 0]));
  const expectedFor = (id) => questionById.get(String(id))?.estimatedSeconds || 0;

  const found = new Map(); // "user day" -> { user, day, flags }
  const add = (user, day, flags) => {
    if (day < sinceDay || day > untilDay) return;
    const key = `${user} ${day}`;
    if (!found.has(key)) found.set(key, { user, day, flags: [] });
    found.get(key).flags.push(...flags);
  };

  groupBy(attempts, (a) => String(a.user)).forEach((list, user) => {
    // After a first try, or after opening the solution (no XP), the answer is known.
    const tried = new Set();
    const rows = list.map((a) => {
      const id = String(a.question);
      const first = !tried.has(id);
      tried.add(id);
      return { at: a.createdAt, question: questionById.get(id)?.code || '', expected: expectedFor(id), correct: a.correct, judge: first && a.mode === 'practice' && !(a.correct && !a.xp) };
    });
    practiceFlags(rows).forEach((flags, day) => add(user, day, flags));
  });
  const sitting = (kind, row, answers, extra) => {
    if (!row.startedAt) return;
    const flag = sittingFlag(kind, answers.filter((x) => x.selected != null).map((x) => ({ expected: expectedFor(x.question), correct: x.correct })), (row.submittedAt - row.startedAt) / 1000, extra);
    if (flag) add(String(row.user), dateInIndia(row.submittedAt), [flag]);
  };
  tests.forEach((t) => sitting('test', t, t.items, { title: titleById.get(String(t.test)) || '' }));
  dailies.forEach((d) => sitting('daily', d, d.answers));
  groupBy(runs, (r) => String(r.user)).forEach((list, user) => {
    codeFlags(list.map((r) => ({ at: r.createdAt, challenge: String(r.challenge), expected: (minutesById.get(String(r.challenge)) || 0) * 60, accepted: r.kind === 'submit' && r.verdict === 'accepted' })))
      .forEach((flags, day) => add(user, day, flags));
  });
  return [...found.values()];
}

const flagged = (flags) => sum(flags, (f) => f.answers);

/**
 * The admin list, newest first: { items, waiting }. The CodeSphere team isn't ranked, so it's left out.
 * Suspicious days are always listed, however old, because their XP can still be given back.
 */
async function fastAnswers({ days = 30, today = dateInIndia() } = {}) {
  const since = shiftDate(today, 1 - days);
  const [found, team] = await Promise.all([findFlags(since, today), teamMemberIds()]);
  const rows = found.filter((r) => !team.has(r.user));
  const reviews = await AnswerReview.find({ $or: [{ outcome: 'suspicious' }, { day: { $gte: since, $lte: today }, user: { $in: rows.map((r) => r.user) } }] }).lean();
  const listed = new Set(rows.map((r) => `${r.user} ${r.day}`));
  reviews.forEach((r) => { if (r.outcome === 'suspicious' && !listed.has(`${r.user} ${r.day}`)) rows.push({ user: String(r.user), day: r.day, flags: r.flags }); });
  const users = await User.find({ _id: { $in: rows.map((r) => r.user) }, role: 'user' }).select('name username profileImage yearOfStudy').lean();
  const userById = new Map(users.map((u) => [String(u._id), u]));
  const reviewOf = new Map(reviews.map((r) => [`${r.user} ${r.day}`, r]));
  const items = rows.filter((r) => userById.has(r.user)).map(({ user, day, flags }) => {
    const u = userById.get(user);
    const review = reviewOf.get(`${user} ${day}`);
    const current = review && review.seen >= flagged(flags);
    return {
      user: { id: user, name: u.name, username: u.username || '', profileImage: u.profileImage?.url || '', year: u.yearOfStudy || '' },
      day,
      flags,
      sections: sectionsOf(flags), // whose XP would be removed
      status: current ? review.outcome : 'waiting',
      review: review ? { outcome: review.outcome, removed: review.removed || [], note: review.note, by: review.byName, at: review.updatedAt } : null,
    };
  }).sort((a, b) => b.day.localeCompare(a.day) || flagged(b.flags) - flagged(a.flags) || a.user.name.localeCompare(b.user.name));
  return { items, waiting: items.filter((x) => x.status === 'waiting').length };
}

const SECTION_NAMES = { aptitude: 'Aptitude', reverse: 'Reverse Coding' };

/** Tells a member that XP was removed or given back. before and after: the sections removed for that day. */
async function tellMember(userId, day, before = [], after = []) {
  const names = (sections) => sections.map((key) => SECTION_NAMES[key]).join(' and ');
  const date = new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const taken = names(after.filter((key) => !before.includes(key)));
  const returned = names(before.filter((key) => !after.includes(key)));
  if (taken) {
    await notify(userId, {
      type: 'system',
      title: `Your ${taken} XP from ${date} was removed`,
      body: 'An admin checked that day because answers came in much faster than expected. XP from your other sections and days still counts. If this is a mistake, contact us and we’ll look at it again.',
      link: '/contact',
    });
  }
  if (returned) {
    await notify(userId, { type: 'system', title: `Your ${returned} XP from ${date} is back`, body: 'An admin looked at that day again, and the XP counts as before.', link: '/leaderboard' });
  }
}

/** Saves a decision, or takes it back when outcome is ''. Returns { status, message } if it can't. */
async function review({ userId, day, outcome, note = '', admin }) {
  if (!mongoose.isValidObjectId(userId) || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !['fine', 'suspicious', ''].includes(outcome)) return { status: 400, message: 'Choose what you decided.' };
  if (String(userId) === String(admin._id)) return { status: 403, message: 'Another admin has to check your own answers.' };
  if (!outcome) {
    const undone = await AnswerReview.findOneAndDelete({ user: userId, day }).lean();
    await recountBirthday(userId, midnight(day));
    await tellMember(userId, day, undone?.removed);
    return {};
  }
  const [found] = await findFlags(day, day, userId);
  if (!found) return { status: 404, message: 'Nothing is flagged for this member on that day.' };
  const removed = outcome === 'suspicious' ? sectionsOf(found.flags) : [];
  const before = await AnswerReview.findOneAndUpdate( // the old one
    { user: userId, day },
    { $set: { outcome, removed, flags: found.flags, note: String(note).trim().slice(0, 300), seen: flagged(found.flags), by: admin._id, byName: admin.name || '' } },
    { upsert: true },
  ).lean();
  await recountBirthday(userId, midnight(day)); // a birthday's triple XP follows the day's XP
  await tellMember(userId, day, before?.removed, removed);
  return {};
}

// ---------- every morning ----------

const JOB = 'fast-answers';
const FROM_HOUR = 9; // India time
const CHECK_MS = 10 * 60 * 1000;
const hourInIndia = (date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(date)) % 24;

/** Tells the admins about yesterday, once a day and only if there is something to check. */
async function tellAdmins(now = new Date()) {
  const today = dateInIndia(now);
  if (hourInIndia(now) < FROM_HOUR) return 0;
  await JobRun.updateOne({ _id: JOB }, { $setOnInsert: { lastDate: '' } }, { upsert: true }).catch((error) => { if (error.code !== 11000) throw error; });
  const claimed = await JobRun.findOneAndUpdate({ _id: JOB, lastDate: { $ne: today } }, { $set: { lastDate: today, lastRunAt: now } }); // the old one
  if (!claimed) return 0;
  try {
    const yesterday = shiftDate(today, -1);
    const waiting = (await fastAnswers({ days: 1, today: yesterday })).waiting;
    if (waiting) {
      await notify(await adminIds(), {
        type: 'system',
        title: `${waiting} ${waiting === 1 ? 'member' : 'members'} answered very fast yesterday`,
        body: 'Have a look and decide if it was fair.',
        link: '/admin/fast-answers',
      });
    }
    return waiting;
  } catch (error) {
    await JobRun.updateOne({ _id: JOB, lastDate: today }, { $set: { lastDate: claimed.lastDate } }); // try again in 10 minutes
    throw error;
  }
}

function startFastAnswers() {
  if (process.env.FAST_ANSWERS === 'off' || !(process.env.RENDER || process.env.NODE_ENV === 'production')) return;
  const run = () => tellAdmins().catch((error) => console.error('Fast answers error:', error.message));
  setTimeout(run, 60 * 1000).unref();
  setInterval(run, CHECK_MS).unref();
}

const forget = (userId) => AnswerReview.deleteMany({ user: userId });

module.exports = { RULES, practiceFlags, sittingFlag, codeFlags, fastAnswers, review, tellAdmins, startFastAnswers, forget };
