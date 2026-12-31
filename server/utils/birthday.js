// Birthdays: triple XP from midnight to midnight, India time, at most once a year.
//
// The XP itself isn't changed where it's earned. The extra (twice what counted that
// day, in every section, after the daily limit) is added on top as a birthday bonus,
// in the total, the level, the weekly board and the half-year race.
const Birthday = require('../models/Birthday');
const { dateInIndia, shiftDate, midnight } = require('./progress');

const EXTRA = 2; // on top of the normal XP, which makes three times
const ONCE_IN_DAYS = 300; // so that correcting a date can't bring a second one soon after
const SETTLE_AFTER_DAYS = 2; // late reviews and GitHub's list have arrived by then

const now = () => new Date(Date.now());
const todayInIndia = () => dateInIndia(now());
const isLeap = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** The month and day that have their birthday on a date: usually one, but 29 February moves to the 28th in other years. */
function birthDaysOn(day) {
  const monthDay = day.slice(5);
  return monthDay === '02-28' && !isLeap(Number(day.slice(0, 4))) ? ['02-28', '02-29'] : [monthDay];
}
const isBirthday = (dateOfBirth, day) => /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth || '') && birthDaysOn(day).includes(dateOfBirth.slice(5));

/** The day and month other members see (MM-DD), or '' if it's hidden or missing. Never the year. */
const publicBirthday = (user) => (!user.birthdayHidden && /^\d{4}-\d{2}-\d{2}$/.test(user.dateOfBirth || '') ? user.dateOfBirth.slice(5) : '');

/** Today's birthday of a member, started if it hasn't been yet, or null. */
async function birthdayToday(user, today = todayInIndia()) {
  if (user?.role !== 'user') return null;
  const recent = await Birthday.findOne({ user: user._id, day: { $gt: shiftDate(today, -ONCE_IN_DAYS) } }).sort({ day: -1 }).lean();
  if (recent) return recent.day === today ? recent : null;
  if (!isBirthday(user.dateOfBirth, today)) return null;
  try {
    return (await Birthday.create({ user: user._id, day: today, year: Number(today.slice(0, 4)) })).toObject();
  } catch (error) {
    if (error.code !== 11000) throw error;
    return Birthday.findOne({ user: user._id, day: today }).lean();
  }
}

// ---------- XP ----------

// Counted for good, and with the daily limit: birthdays saved before it are counted again.
const isSettled = (row) => row.bonusXp !== null && row.limited === true;

/** Map userId -> extra XP earned on one day by the members given. */
async function extraOn(day, userIds, options) {
  const { periodScores } = require('./periodXp');
  const { scores } = await periodScores(midnight(day), midnight(shiftDate(day, 1)), userIds, options);
  return new Map([...scores].map(([id, xp]) => [id, xp * EXTRA]));
}

/** Map userId -> birthday XP. since/until (exclusive) limit it to birthdays in a period. */
async function birthdayXp({ userIds = null, since = null, until = null } = {}) {
  const rows = await Birthday.find({
    ...(userIds ? { user: { $in: userIds } } : {}),
    ...(since || until ? { day: { ...(since ? { $gte: dateInIndia(since) } : {}), ...(until ? { $lt: dateInIndia(until) } : {}) } } : {}),
  }).select('user day bonusXp limited gift.xp').lean();
  const live = new Map(); // day -> user ids
  for (const row of rows) if (!isSettled(row)) live.set(row.day, [...(live.get(row.day) || []), row.user]);
  const extra = new Map(await Promise.all([...live].map(async ([day, ids]) => [day, await extraOn(day, ids)])));
  const result = new Map();
  for (const row of rows) {
    const id = String(row.user);
    const xp = (isSettled(row) ? row.bonusXp : extra.get(row.day).get(id) || 0) + (row.gift?.xp || 0);
    if (xp) result.set(id, (result.get(id) || 0) + xp);
  }
  return result;
}

const birthdayCount = (userId) => Birthday.countDocuments({ user: userId });

// Counts finished birthdays for good, so they needn't be worked out again.
async function settle(today = todayInIndia()) {
  const rows = await Birthday.find({ $or: [{ bonusXp: null }, { limited: { $ne: true } }], day: { $lte: shiftDate(today, -SETTLE_AFTER_DAYS) } }).select('user day').lean();
  if (!rows.length) return 0;
  // Without GitHub's list, merged pull requests would be missing.
  if (!(await require('./openSource').mergedPulls()).ready) return 0;
  const days = new Map();
  for (const row of rows) days.set(row.day, [...(days.get(row.day) || []), row]);
  for (const [day, list] of days) {
    const extra = await extraOn(day, list.map((r) => r.user), { strict: true });
    await Birthday.bulkWrite(list.map((r) => ({ updateOne: { filter: { _id: r._id }, update: { $set: { bonusXp: extra.get(String(r.user)) || 0, limited: true } } } })));
  }
  return rows.length;
}

/** A project approved late can add XP to a birthday already counted for good: have it counted again. */
const recountBirthday = (userId, date) => Birthday.updateOne({ user: userId, day: dateInIndia(date) }, { $set: { limited: false } });

const forget = (userId) => Promise.all([
  Birthday.deleteMany({ user: userId }),
  Birthday.updateMany({ 'wishes.from': userId }, { $pull: { wishes: { from: userId } } }),
]);

module.exports = { EXTRA, todayInIndia, midnight, birthDaysOn, isBirthday, publicBirthday, birthdayToday, birthdayXp, birthdayCount, settle, recountBirthday, forget };
