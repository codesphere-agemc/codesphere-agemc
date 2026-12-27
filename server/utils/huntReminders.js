// Tells members when a Lost Commit clue opens: 7 PM on 1 to 5 January, in the
// bell and on phones and browsers that allowed notifications. Only while the
// hunt is on, once an evening, and members can turn it off in the bell's
// settings. Live server only, with the same switch as the other reminders
// (DAILY_PRACTICE_NOTIFICATIONS=off).
//
// Says nothing about a clue: phones show notifications on a locked screen.
const JobRun = require('../models/JobRun');
const User = require('../models/User');
const { DAYS, getHunt, opensAt } = require('./hunt');
const { notify } = require('./notify');
const { enabled } = require('./practiceReminders');
const { dateInIndia } = require('./progress');

const JOB = 'hunt-clue';
const CHECK_MS = 60 * 1000;
const LATE_MS = 3 * 60 * 60 * 1000; // a server that wakes up after 10 PM stays quiet

function message(day) {
  if (day === 1) return { title: 'The Lost Commit: the first clue is open', body: 'The first commit of 2027 is missing. Five clues, one every evening.' };
  if (day === DAYS) return { title: 'The Lost Commit: the last clue is open', body: 'Put the commit back together. The first three to finish win a digital medal.' };
  return { title: `The Lost Commit: clue ${day} is open`, body: `There is a hint for clue ${day - 1} now too, if you are still looking.` };
}

async function tick(now = new Date()) {
  if (!enabled()) return 0;
  const at = now.getTime();
  const day = Array.from({ length: DAYS }, (_, i) => i + 1).find((d) => at >= opensAt(d) && at < opensAt(d) + LATE_MS);
  if (!day) return 0;
  const hunt = await getHunt();
  if (!hunt.enabled || hunt.clues.length !== DAYS) return 0;

  // Claimed first, so a restart or a second server never sends it twice.
  const today = dateInIndia(now);
  const claimed = await JobRun.findOneAndUpdate(
    { _id: JOB, lastDate: { $ne: today } },
    { $set: { lastDate: today, lastRunAt: now, sent: 0 } },
    { upsert: true, returnDocument: 'after' },
  ).catch((error) => (error.code === 11000 ? null : Promise.reject(error)));
  if (!claimed) return 0;

  const members = await User.find({ role: 'user', mutedNotifications: { $ne: JOB } }).select('_id').lean();
  await notify(members.map((m) => m._id), { type: JOB, ...message(day), link: '/hunt' });
  await JobRun.updateOne({ _id: JOB }, { $set: { sent: members.length } });
  console.log(`Lost Commit clue ${day}: told ${members.length} members.`);
  return members.length;
}

function startHuntReminders() {
  if (!enabled()) return;
  const run = () => tick().catch((error) => console.error('Hunt reminder error:', error.message));
  setTimeout(run, 30 * 1000).unref();
  setInterval(run, CHECK_MS).unref();
}

module.exports = { startHuntReminders, tick };
