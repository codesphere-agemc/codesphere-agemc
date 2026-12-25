// The daily practice email: today's aptitude challenge, the daily bug, the
// member's active project and one coding problem they haven't solved. Members
// active in the last 7 days get it every day; those last active (or who joined)
// up to 30 days ago get it every third day, a third of them each day.
//
// Settings: DAILY_PRACTICE_EMAIL=off disables it, =on also allows it outside the
// live server (a local copy uses the real members, so it never sends by default).
// DAILY_PRACTICE_HOUR (0-23, India time, default 8) sets the time.
const JobRun = require('../models/JobRun');
const User = require('../models/User');
const DebugProgress = require('../models/DebugProgress');
const ChallengeProgress = require('../models/ChallengeProgress');
const { DailyActivity } = require('../models/Insight');
const { GuidedProject, GuidedProgress } = require('../models/Project');
const { ReverseChallenge, ReverseAttempt } = require('../models/Reverse');
const { AptitudeAttempt, AptitudeTestAttempt, AptitudeDailyAttempt } = require('../models/Aptitude');
const { isEmailConfigured, unsubscribeToken } = require('./newsletter');
const { escapeHtml, renderEmail, siteUrl, apiUrl, preferencesUrl } = require('./emailTemplates');
const { activityFor } = require('./guidedActivity');
const { dateInIndia, shiftDate, liveStreak } = require('./progress');
const { sendEmail, sendBulk, emailQuota } = require('./mailer');

const JOB = 'daily-practice';
const ACTIVE_DAYS = 30;
const EVERY_DAY_DAYS = 7;
const LESS_ACTIVE_EVERY = 3; // days between emails for everyone else
const BATCH_SIZE = 500;
const LAST_HOUR = 21; // a server that wakes up later than this waits for tomorrow
const CHECK_MS = 10 * 60 * 1000;

const sendHour = () => {
  const value = process.env.DAILY_PRACTICE_HOUR;
  const hour = Number(value);
  return value && Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 8;
};
const enabled = () => {
  if (process.env.DAILY_PRACTICE_EMAIL === 'off') return false;
  if (process.env.DAILY_PRACTICE_EMAIL === 'on') return true;
  return Boolean(process.env.RENDER) || process.env.NODE_ENV === 'production';
};
const hourInIndia = (date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(date)) % 24;
const indiaMidnight = (day) => new Date(`${day}T00:00:00+05:30`).getTime();
const dayNumber = (day) => Math.floor(new Date(`${day}T00:00:00Z`).getTime() / 86400000);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------- who gets it ----------

// Members with the email on who were active or joined recently, latest first,
// as { user, at }.
async function activeMembers(today) {
  const since = new Date(indiaMidnight(shiftDate(today, -ACTIVE_DAYS)));
  const latest = (Model, field) => Model.aggregate([
    { $match: { [field]: { $gte: since } } },
    { $group: { _id: '$user', at: { $max: `$${field}` } } },
  ]);
  const [users, ...sources] = await Promise.all([
    User.find({ role: 'user', email: { $nin: ['', null] }, practiceEmailsOptOut: { $ne: true } }).select('_id name email createdAt').lean(),
    latest(DailyActivity, 'lastAt'),
    ...[DebugProgress, ChallengeProgress, GuidedProgress, ReverseAttempt, AptitudeAttempt, AptitudeTestAttempt, AptitudeDailyAttempt].map((Model) => latest(Model, 'updatedAt')),
  ]);
  const lastSeen = new Map();
  for (const { _id, at } of sources.flat()) lastSeen.set(String(_id), Math.max(lastSeen.get(String(_id)) || 0, at.getTime()));
  return users
    .map((user) => ({ user, at: Math.max(lastSeen.get(String(user._id)) || 0, user.createdAt ? new Date(user.createdAt).getTime() : 0) }))
    .filter((row) => row.at >= since.getTime())
    .sort((a, b) => b.at - a.at);
}

// Members whose turn it is today. The end of the id puts each less active member
// in a fixed group, and the groups take turns.
async function membersDue(today) {
  const everyDaySince = indiaMidnight(shiftDate(today, -EVERY_DAY_DAYS));
  const turn = dayNumber(today) % LESS_ACTIVE_EVERY;
  return (await activeMembers(today))
    .filter(({ user, at }) => at >= everyDaySince || parseInt(String(user._id).slice(-6), 16) % LESS_ACTIVE_EVERY === turn)
    .map((row) => row.user);
}

// ---------- what each member sees ----------

const byUser = (rows) => new Map(rows.map((row) => [String(row.user), row]));

async function loadPractice(users, today) {
  // Required here because the route files load a lot more than this needs.
  const { ensureDaily } = require('../routes/aptitudeDailyRoutes');
  const ids = users.map((u) => u._id);
  const [aptitude, aptitudeDone, bugs, projects, progress, problems, solved] = await Promise.all([
    ensureDaily(today),
    AptitudeDailyAttempt.find({ day: today, user: { $in: ids }, submittedAt: { $ne: null } }).select('user').lean(),
    DebugProgress.find({ user: { $in: ids } }).lean(),
    GuidedProject.find({ status: 'published' }).select('slug title summary milestones').sort({ _id: 1 }).lean(),
    GuidedProgress.find({ user: { $in: ids }, completedAt: null }).sort({ updatedAt: 1 }).lean(),
    ReverseChallenge.find({ status: 'published' }).select('slug title level topic points estMinutes').sort({ _id: 1 }).lean(),
    ReverseAttempt.aggregate([
      { $match: { user: { $in: ids }, kind: 'submit', verdict: 'accepted' } },
      { $group: { _id: '$user', challenges: { $addToSet: '$challenge' } } },
    ]),
  ]);
  const activity = await activityFor(projects.map((p) => p._id), null);
  const working = (project) => activity.get(String(project._id))?.working || 0;
  const projectById = new Map(projects.map((p) => [String(p._id), p]));
  return {
    today,
    dayNumber: dayNumber(today),
    aptitude,
    aptitudeDone: new Set(aptitudeDone.map((a) => String(a.user))),
    bugs: byUser(bugs),
    projectById,
    // Sorted oldest first, so the latest one a member touched wins.
    progress: byUser(progress.filter((p) => projectById.has(String(p.guided)))),
    popular: [...projects].sort((a, b) => working(b) - working(a))[0] || null,
    working,
    problems,
    solved: new Map(solved.map((s) => [String(s._id), new Set(s.challenges.map(String))])),
  };
}

function aptitudePart(user, data) {
  if (!data.aptitude) return null;
  const { questions, seconds, xp } = data.aptitude;
  const done = data.aptitudeDone.has(String(user._id));
  return {
    label: 'Aptitude',
    title: done ? 'Done for today' : 'Today’s aptitude challenge',
    text: done ? 'You’ve finished today’s set. See how you did.' : `${plural(questions.length, 'question')} in ${plural(Math.round(seconds / 60), 'minute')}. Earn up to ${xp} XP.`,
    action: done ? 'See your result' : 'Start the challenge',
    path: '/aptitude/daily',
  };
}

function bugPart(user, data) {
  const progress = data.bugs.get(String(user._id));
  const streak = liveStreak(progress, data.today);
  const done = progress?.lastCompletedDate === data.today;
  let text = 'Spot the problem and pick the fix. Solve one every day to build a streak.';
  if (done) text = `You’ve solved today’s bug. Your streak is ${plural(streak, 'day')}.`;
  else if (streak) text = `Your streak is ${plural(streak, 'day')}. Solve today’s bug to keep it going.`;
  return {
    label: 'Daily bug', title: done ? 'Done for today' : 'Today’s bug is ready', text, action: done ? 'Open the arena' : 'Fix the bug', path: '/playground#debugging-arena', streak: done ? 0 : streak,
  };
}

function projectPart(user, data) {
  const mine = data.progress.get(String(user._id));
  if (mine) {
    const project = data.projectById.get(String(mine.guided));
    const done = new Set(mine.done);
    const tasks = (project.milestones || []).flatMap((m, mi) => m.tasks.map((task, ti) => ({ task, done: done.has(`${mi}:${ti}`) })));
    const next = tasks.find((t) => !t.done);
    const percent = tasks.length ? Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100) : 0;
    return {
      label: 'Your active project', title: project.title, text: `${percent}% done. ${next ? `Next: ${next.task}` : 'All steps are ticked. Submit it to finish.'}`, action: 'Continue building', path: `/projects/guided/${project.slug}`,
    };
  }
  const project = data.popular;
  if (!project) return null;
  const count = data.working(project);
  return {
    label: 'Start a project', title: project.title, text: `${project.summary || ''}${count ? ` ${plural(count, 'student is', 'students are')} building it now.` : ''}`.trim(), action: 'See the project', path: `/projects/guided/${project.slug}`,
  };
}

// A different unsolved problem each day; once everything is solved, any problem.
function problemPart(user, data) {
  const solved = data.solved.get(String(user._id));
  const unsolved = solved ? data.problems.filter((p) => !solved.has(String(p._id))) : data.problems;
  const pool = unsolved.length ? unsolved : data.problems;
  if (!pool.length) return null;
  const problem = pool[data.dayNumber % pool.length];
  return {
    label: 'Coding problem', title: problem.title, text: `${problem.level} · ${problem.topic} · about ${problem.estMinutes} min · ${problem.points} XP`, action: 'Solve it', path: `/reverse-coding/${problem.slug}`,
  };
}

function practiceEmail(user, data) {
  const firstName = (user.name || '').trim().split(/\s+/)[0] || 'there';
  const bug = bugPart(user, data);
  const parts = [aptitudePart(user, data), bug, projectPart(user, data), problemPart(user, data)].filter(Boolean);
  const subject = bug.streak
    ? `${firstName}, keep your ${bug.streak}-day streak going`
    : `${firstName}, your practice for today`;
  const intro = `Hi ${firstName}, here’s your practice for today. Even one of these keeps you moving.`;
  const url = (part) => `${siteUrl()}${part.path}`;
  const unsubscribe = `${apiUrl()}/newsletter/unsubscribe?u=${user._id}&t=${unsubscribeToken(user._id)}&list=practice`;
  const rows = parts.map((part, i) => `
      <tr><td style="padding:18px 0;${i ? 'border-top:1px solid #e6edf4' : ''}">
        <div style="color:#c2492a;font-size:13px;font-weight:700">${escapeHtml(part.label)}</div>
        <div style="margin-top:3px;color:#12293f;font-size:18px;font-weight:800;line-height:1.35">${escapeHtml(part.title)}</div>
        <div style="margin-top:4px;color:#52677a;font-size:14px;line-height:1.6">${escapeHtml(part.text)}</div>
        <a href="${escapeHtml(url(part))}" target="_blank" style="display:inline-block;margin-top:8px;color:#c2492a;font-size:14px;font-weight:700;text-decoration:underline">${escapeHtml(part.action)}</a>
      </td></tr>`).join('');
  return {
    to: [{ email: user.email, name: user.name }],
    subject,
    htmlContent: renderEmail({
      preheader: parts.map((p) => p.title).join(' · ').slice(0, 150),
      title: 'Today’s practice',
      intro,
      body: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rows}</table>`,
      footerNote: 'You get this because daily practice emails are on in your CodeSphere email preferences.',
      unsubscribeUrl: unsubscribe,
      preferencesUrl: preferencesUrl(),
    }),
    textContent: [intro, ...parts.map((p) => `${p.label}: ${p.title}\n${p.text}\n${url(p)}`), `Stop these emails: ${unsubscribe}`].join('\n\n'),
  };
}

// ---------- sending ----------

/**
 * Send today's emails. If there aren't enough emails left for everyone, the
 * most recently active members get theirs and the rest are counted in `skipped`.
 */
async function sendDailyPractice(today = dateInIndia()) {
  const members = await membersDue(today);
  if (!members.length) return { sent: 0, attempted: 0, skipped: 0 };
  const { bulkLeft } = await emailQuota({ fresh: true });
  // With nothing left, sendBulk records the stop on the Analytics page.
  const recipients = bulkLeft > 0 ? members.slice(0, bulkLeft) : members;
  const skipped = members.length - recipients.length;
  const data = await loadPractice(recipients, today);
  const result = await sendBulk({ kind: 'reminders', subject: 'Daily practice', recipients: recipients.length }, async () => {
    let sent = 0;
    const sender = { name: process.env.BREVO_SENDER_NAME || 'CodeSphere', email: process.env.BREVO_SENDER_EMAIL };
    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
      const versions = recipients.slice(i, i + BATCH_SIZE).map((user) => practiceEmail(user, data));
      try {
        await sendEmail({
          sender,
          replyTo: { email: process.env.BREVO_REPLY_TO || sender.email, name: sender.name },
          subject: 'Your practice for today',
          htmlContent: versions[0].htmlContent,
          messageVersions: versions,
        }, { kind: 'reminders', recipients: versions.length });
        sent += versions.length;
      } catch {
        // Already logged; carry on with the next batch.
      }
    }
    return { sent, attempted: recipients.length };
  });
  return { sent: result.sent, attempted: members.length, skipped: result.blocked ? members.length : skipped };
}

async function tick(now = new Date()) {
  if (!enabled() || !isEmailConfigured()) return null;
  const hour = hourInIndia(now);
  if (hour < sendHour() || hour > Math.max(LAST_HOUR, sendHour())) return null;
  const today = dateInIndia(now);
  // Claim today's run first, so a restart or a second server never sends it twice.
  const claimed = await JobRun.findOneAndUpdate(
    { _id: JOB, lastDate: { $ne: today } },
    { $set: { lastDate: today, lastRunAt: now, sent: 0, skipped: 0 } },
    { upsert: true, new: true },
  ).catch((error) => (error.code === 11000 ? null : Promise.reject(error)));
  if (!claimed) return null;
  const result = await sendDailyPractice(today);
  await JobRun.updateOne({ _id: JOB }, { $set: { sent: result.sent, skipped: result.skipped } });
  console.log(`Daily practice email: sent ${result.sent} of ${result.attempted}${result.skipped ? `, ${result.skipped} left out by the email limit` : ''}.`);
  return result;
}

function startDailyPractice() {
  if (!enabled()) return;
  const run = () => tick().catch((error) => console.error('Daily practice email error:', error.message));
  setTimeout(run, 60 * 1000).unref();
  setInterval(run, CHECK_MS).unref();
}

module.exports = { startDailyPractice, sendDailyPractice, membersDue, loadPractice, practiceEmail, tick, enabled };
