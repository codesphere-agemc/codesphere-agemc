// Birthdays (utils/birthday.js). Mounted on /api/birthday.
const { randomInt } = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const { protect } = require('../middleware/authMiddleware');
const Birthday = require('../models/Birthday');
const Notification = require('../models/Notification');
const User = require('../models/User');
const WISHES = require('../data/birthdayWishes');
const { syncBadgesQuietly } = require('../utils/badges');
const { birthDaysOn, birthdayCount, birthdayToday, birthdayXp, isBirthday, midnight, todayInIndia } = require('../utils/birthday');
const { startToday } = require('../utils/birthdayJob');
const { notify } = require('../utils/notify');
const { shiftDate } = require('../utils/progress');

const router = express.Router();
const GIFT_XP = [20, 100];
const COMING_DAYS = 7;
const wishText = new Map(WISHES.map((w) => [w.id, w.text]));
const person = (user) => ({ id: String(user._id), name: user.name, username: user.username || '', profileImage: user.profileImage?.url || '' });

const handle = (message, work) => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { status, ...body } = await work(req);
    return res.status(status || 200).json(body);
  } catch (error) {
    console.error('Birthday error:', error);
    return res.status(500).json({ message });
  }
};

// GET /api/birthday: { birthday } is null on every other day.
router.get('/', protect, handle('Could not load your birthday.', async (req) => {
  const birthday = await birthdayToday(req.user);
  if (!birthday) return { birthday: null };
  const extra = (await birthdayXp({ userIds: [req.user._id], since: midnight(birthday.day), until: midnight(shiftDate(birthday.day, 1)) })).get(String(req.user._id)) || 0;
  const [count, people] = await Promise.all([
    birthdayCount(req.user._id),
    User.find({ _id: { $in: birthday.wishes.map((w) => w.from) } }).select('name username profileImage').lean(),
  ]);
  const byId = new Map(people.map((p) => [String(p._id), p]));
  return {
    birthday: {
      day: birthday.day,
      endsAt: midnight(shiftDate(birthday.day, 1)),
      extraXp: extra - birthday.gift.xp,
      giftXp: birthday.gift.openedAt ? birthday.gift.xp : null,
      count,
      wishes: birthday.wishes.filter((w) => byId.has(String(w.from)) && wishText.has(w.wish)).reverse()
        .map((w) => ({ from: person(byId.get(String(w.from))), text: wishText.get(w.wish) })),
    },
  };
}));

// POST /api/birthday/gift: opens the gift box, once.
router.post('/gift', protect, handle('Could not open your gift. Try again.', async (req) => {
  const birthday = await birthdayToday(req.user);
  if (!birthday) return { status: 404, message: 'Gift boxes open only on your birthday.' };
  const xp = randomInt(GIFT_XP[0], GIFT_XP[1] + 1);
  const opened = await Birthday.findOneAndUpdate(
    { _id: birthday._id, 'gift.openedAt': null },
    { $set: { gift: { xp, openedAt: new Date() } } },
    { returnDocument: 'after' },
  ).lean();
  if (!opened) return { giftXp: (await Birthday.findById(birthday._id).lean()).gift.xp, newBadges: [] };
  return { giftXp: opened.gift.xp, newBadges: await syncBadgesQuietly(req.user._id) };
}));

// The job starts birthdays within ten minutes of midnight. This covers the wait.
let started = { day: '', work: null };
function ensureStarted(today) {
  if (started.day !== today) {
    const work = startToday(today);
    started = { day: today, work };
    work.catch(() => { if (started.work === work) started = { day: '', work: null }; });
  }
  return started.work;
}

// Birthdays in the next week, the nearest first.
async function comingUp(today, exceptId) {
  const days = Array.from({ length: COMING_DAYS }, (_, i) => shiftDate(today, i + 1));
  const users = await User.find({
    _id: { $ne: exceptId }, role: 'user', birthdayHidden: { $ne: true }, dateOfBirth: { $regex: `^\\d{4}-(${days.flatMap(birthDaysOn).join('|')})$` },
  }).select('name username profileImage dateOfBirth').sort({ name: 1 }).lean();
  return days.flatMap((day) => users.filter((u) => isBirthday(u.dateOfBirth, day)).map((u) => ({ ...person(u), day })));
}

// GET /api/birthday/today: whose birthday it is, and whose is coming up, without
// anyone's age. Members who hide theirs aren't listed.
router.get('/today', protect, handle('Could not load today’s birthdays.', async (req) => {
  const today = todayInIndia();
  await ensureStarted(today);
  const [rows, coming] = await Promise.all([
    Birthday.find({ day: today, user: { $ne: req.user._id } }).select('user wishes').lean(),
    comingUp(today, req.user._id),
  ]);
  const users = await User.find({ _id: { $in: rows.map((r) => r.user) }, role: 'user', birthdayHidden: { $ne: true } })
    .select('name username profileImage').sort({ name: 1 }).lean();
  const wishes = new Map(rows.map((r) => [String(r.user), r.wishes.find((w) => String(w.from) === String(req.user._id))]));
  return {
    members: users.map((user) => ({ ...person(user), sent: wishText.get(wishes.get(String(user._id))?.wish) || '' })),
    choices: WISHES,
    coming,
  };
}));

// One notification for all of someone's wishes: the first one sends it, later
// ones only change its words.
async function tellAboutWish(userId, day, sender, count) {
  const title = count === 1 ? `${sender} wished you a happy birthday` : `${sender} and ${count - 1} ${count === 2 ? 'other' : 'others'} wished you a happy birthday`;
  if (count === 1) {
    await notify(userId, { type: 'birthday', title, body: 'Read it on your dashboard.', link: '/user/overview' });
    return;
  }
  await Notification.updateOne(
    { user: userId, type: 'birthday', title: /wished you a happy birthday$/, createdAt: { $gte: midnight(day) } },
    { $set: { title, body: 'Read them on your dashboard.', read: false } },
  );
}

// POST /api/birthday/wish/:userId { wish }: one each.
router.post('/wish/:userId', protect, handle('Could not send your wish. Try again.', async (req) => {
  const { userId } = req.params;
  if (req.user.role !== 'user') return { status: 403, message: 'Only members can send wishes.' };
  if (!wishText.has(req.body?.wish)) return { status: 400, message: 'Choose a wish.' };
  if (!mongoose.isValidObjectId(userId) || userId === String(req.user._id)) return { status: 400, message: 'Choose another member.' };
  const day = todayInIndia();
  if (!(await User.exists({ _id: userId, role: 'user', birthdayHidden: { $ne: true } })) || !(await Birthday.exists({ user: userId, day }))) {
    return { status: 404, message: 'It isn’t their birthday today.' };
  }
  const birthday = await Birthday.findOneAndUpdate(
    { user: userId, day, 'wishes.from': { $ne: req.user._id } },
    { $push: { wishes: { from: req.user._id, wish: req.body.wish, at: new Date() } } },
    { returnDocument: 'after' },
  ).select('wishes').lean();
  if (!birthday) return { status: 409, message: 'You’ve already sent a wish.' };
  await tellAboutWish(userId, day, req.user.name, birthday.wishes.length);
  return { sent: wishText.get(req.body.wish) };
}));

module.exports = router;
