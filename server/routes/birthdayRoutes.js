// Birthdays (utils/birthday.js). Mounted on /api/birthday.
const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { birthdayToday, birthdayXp, midnight } = require('../utils/birthday');
const { shiftDate } = require('../utils/progress');

const router = express.Router();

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
  return { birthday: { day: birthday.day, extraXp: extra - birthday.gift.xp, endsAt: midnight(shiftDate(birthday.day, 1)) } };
}));

module.exports = router;
