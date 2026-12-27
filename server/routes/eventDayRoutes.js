// Everything around the day of an event: checking in at the door.
// Mounted on /api/events, before eventRoutes.
const express = require('express');
const mongoose = require('mongoose');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { createLimiter } = require('../utils/rateLimit');
const checkIn = require('../utils/checkIn');

const router = express.Router();
const writeLimiter = createLimiter({ windowMs: 10 * 60 * 1000, max: 30 });

// Runs work(req) and sends what it returns: { status?, ...body }.
const handle = (message, work) => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { status, ...body } = await work(req);
    return res.status(status || 200).json(body);
  } catch (error) {
    console.error('Event day error:', error);
    return res.status(500).json({ message });
  }
};

router.param('id', (req, res, next, id) => (mongoose.isValidObjectId(id) ? next() : res.status(400).json({ message: 'Invalid event ID.' })));

function memberOnly(req, res, next) {
  if (req.user?.role === 'user') return next();
  return res.status(403).json({ message: 'This is for members. Sign in with your member account.' });
}

// ---------- check-in ----------

// POST /api/events/:id/check-in/scan { code } -> { pass, event }
// No limit per address: a whole hall shares one Wi-Fi, and codes can't be guessed.
router.post('/:id/check-in/scan', handle('Could not read that code. Try again.', (req) => checkIn.scan(req.params.id, req.body?.code)));

// POST /api/events/:id/check-in { pass }
router.post('/:id/check-in', protect, memberOnly, writeLimiter, handle('Could not check you in. Try again.', (req) => checkIn.checkIn(req.params.id, req.user, req.body?.pass)));

// GET /api/events/admin/:id/check-in: the organiser's screen.
router.get('/admin/:id/check-in', protect, adminOnly, handle('Could not load check-in.', (req) => checkIn.screen(req.params.id)));

module.exports = router;
