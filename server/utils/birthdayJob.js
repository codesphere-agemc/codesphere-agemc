// Runs every 10 minutes: starts today's birthdays just after midnight, and
// counts the XP of finished ones for good (utils/birthday.js).
//
// BIRTHDAYS=off disables it, =on also allows it outside the live server (a local
// copy uses the real members, so it never runs by default).
const User = require('../models/User');
const { dateInIndia } = require('./progress');
const { birthDaysOn, birthdayToday, settle } = require('./birthday');

const CHECK_MS = 10 * 60 * 1000;

const enabled = () => {
  if (process.env.BIRTHDAYS === 'off') return false;
  if (process.env.BIRTHDAYS === 'on') return true;
  return Boolean(process.env.RENDER) || process.env.NODE_ENV === 'production';
};

/** Today's birthdays as [{ user, birthday }], started if they haven't been. */
async function startToday(today) {
  const users = await User.find({ role: 'user', dateOfBirth: { $regex: `-(${birthDaysOn(today).join('|')})$` } })
    .select('name email role dateOfBirth').lean();
  const rows = [];
  for (const user of users) {
    const birthday = await birthdayToday(user, today);
    if (birthday) rows.push({ user, birthday });
  }
  return rows;
}

async function tick(now = new Date()) {
  if (!enabled()) return null;
  const today = dateInIndia(now);
  const rows = await startToday(today);
  await settle(today);
  return { birthdays: rows.length };
}

function startBirthdays() {
  if (!enabled()) return;
  const run = () => tick().catch((error) => console.error('Birthday error:', error.message));
  setTimeout(run, 30 * 1000).unref();
  setInterval(run, CHECK_MS).unref();
}

module.exports = { startBirthdays, startToday, tick, enabled };
