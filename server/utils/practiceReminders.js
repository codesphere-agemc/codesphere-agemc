// Phone reminders for members who use the Android app: today's aptitude
// challenge in the morning and the daily bug in the evening. Anyone who has
// already done it that day is skipped, and each can be turned off in the bell's
// settings. (The daily practice email is separate: utils/dailyPractice.js.)
//
// DAILY_PRACTICE_NOTIFICATIONS=off disables them, =on also allows them outside
// the live server (a local copy uses the real members, so it never sends by default).
const JobRun = require('../models/JobRun');
const User = require('../models/User');
const DebugProgress = require('../models/DebugProgress');
const { AptitudeDailyAttempt, AptitudeProgress } = require('../models/Aptitude');
const { dateInIndia, liveStreak } = require('./progress');
const { notify } = require('./notify');
const { countsFor } = require('./revision');

const APP_DAYS = 14; // the app checks in by itself, so a longer silence means it was removed
const LAST_HOUR = 21; // a server that wakes up later than this waits for tomorrow
const CHECK_MS = 10 * 60 * 1000;

const enabled = () => {
  if (process.env.DAILY_PRACTICE_NOTIFICATIONS === 'off') return false;
  if (process.env.DAILY_PRACTICE_NOTIFICATIONS === 'on') return true;
  return Boolean(process.env.RENDER) || process.env.NODE_ENV === 'production';
};
const hourInIndia = (date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(date)) % 24;
const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

async function aptitudeReminder(users, today) {
  // Required here because the route file loads a lot more than this needs.
  const { ensureDaily } = require('../routes/aptitudeDailyRoutes');
  const daily = await ensureDaily(today);
  if (!daily) return null;
  const [done, progress] = await Promise.all([
    AptitudeDailyAttempt.find({ day: today, user: { $in: users }, submittedAt: { $ne: null } }).select('user').lean(),
    AptitudeProgress.find({ user: { $in: users } }).lean(),
  ]);
  const about = `${plural(daily.questions.length, 'question')} in ${plural(Math.round(daily.seconds / 60), 'minute')}. Earn up to ${daily.xp} XP.`;
  return {
    done: new Set(done.map((a) => String(a.user))),
    progress,
    extra: await countsFor(progress, today), // questions to revise (smart revision)
    message: (streak, revise) => ({
      title: 'Today’s aptitude challenge is ready',
      body: `${streak ? `Keep your ${streak}-day streak going. ` : ''}${about}${revise ? ` Then revise ${revise} you got wrong before.` : ''}`,
      link: '/aptitude/daily',
    }),
  };
}

async function bugReminder(users, today) {
  const progress = await DebugProgress.find({ user: { $in: users } }).lean();
  return {
    done: new Set(progress.filter((p) => p.lastCompletedDate === today).map((p) => String(p.user))),
    progress,
    message: (streak) => ({
      title: streak ? `Keep your ${streak}-day streak going` : 'Today’s bug is waiting for you',
      body: streak ? 'Fix today’s bug before midnight to keep it.' : 'Spot the problem and pick the fix. Solve one every day to build a streak.',
      link: '/playground#debugging-arena',
    }),
  };
}

const REMINDERS = [
  { type: 'aptitude-daily', hour: 9, load: aptitudeReminder },
  { type: 'bug-daily', hour: 18, load: bugReminder },
];

async function sendReminder({ type, load }, now = new Date()) {
  const today = dateInIndia(now);
  const since = new Date(now.getTime() - APP_DAYS * 24 * 60 * 60 * 1000);
  const users = (await User.find({ role: 'user', appSeenAt: { $gte: since }, mutedNotifications: { $ne: type } }).select('_id').lean()).map((u) => u._id);
  if (!users.length) return 0;
  const reminder = await load(users, today);
  if (!reminder) return 0;
  const streaks = new Map(reminder.progress.map((p) => [String(p.user), liveStreak(p, today) || 0]));
  // Members with the same numbers get the same text, so they are sent together.
  const groups = new Map();
  for (const id of users.map(String)) {
    if (reminder.done.has(id)) continue;
    const key = `${streaks.get(id) || 0} ${reminder.extra?.get(id) || 0}`;
    groups.set(key, [...(groups.get(key) || []), id]);
  }
  let sent = 0;
  for (const [key, ids] of groups) {
    await notify(ids, { type, ...reminder.message(...key.split(' ').map(Number)) });
    sent += ids.length;
  }
  return sent;
}

async function tick(now = new Date()) {
  if (!enabled()) return {};
  const hour = hourInIndia(now);
  const today = dateInIndia(now);
  const result = {};
  for (const reminder of REMINDERS) {
    if (hour < reminder.hour || hour > LAST_HOUR) continue;
    // Claim today's run first, so a restart or a second server never sends it twice.
    const claimed = await JobRun.findOneAndUpdate(
      { _id: reminder.type, lastDate: { $ne: today } },
      { $set: { lastDate: today, lastRunAt: now, sent: 0 } },
      { upsert: true, returnDocument: 'after' },
    ).catch((error) => (error.code === 11000 ? null : Promise.reject(error)));
    if (!claimed) continue;
    const sent = await sendReminder(reminder, now);
    await JobRun.updateOne({ _id: reminder.type }, { $set: { sent } });
    console.log(`Reminder ${reminder.type}: sent to ${plural(sent, 'member')}.`);
    result[reminder.type] = sent;
  }
  return result;
}

function startPracticeReminders() {
  if (!enabled()) return;
  const run = () => tick().catch((error) => console.error('Practice reminder error:', error.message));
  setTimeout(run, 60 * 1000).unref();
  setInterval(run, CHECK_MS).unref();
}

module.exports = { startPracticeReminders, tick, enabled };
