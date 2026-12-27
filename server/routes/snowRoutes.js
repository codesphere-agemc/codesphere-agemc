// Snow builds that everyone can see. See utils/snow.js.
const express = require('express');
const { isValidObjectId } = require('mongoose');
const { protect, adminOnly, optionalAuth, isAdmin } = require('../middleware/authMiddleware');
const { createLimiter } = require('../utils/rateLimit');
const snow = require('../utils/snow');

const router = express.Router();
const limit = createLimiter({ windowMs: 10 * 60 * 1000, max: 120, message: 'You’re building very fast. Take a short break.' });

const handle = (work) => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    if (req.params.id && !isValidObjectId(req.params.id)) return res.status(404).json({ message: 'That build has melted.' });
    return res.json(await work(req));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error('Snow build error:', error.message);
    return res.status(500).json({ message: 'Could not save the snow. Try again.' });
  }
};

// ---------- admin ----------

router.get('/admin', protect, adminOnly, handle(() => snow.adminView()));

// PUT /api/snow/admin { enabled }
router.put('/admin', protect, adminOnly, handle(async (req) => {
  if (typeof req.body?.enabled !== 'boolean') throw Object.assign(new Error('Send enabled as true or false.'), { status: 400 });
  await snow.setEnabled(req.body.enabled, req.user._id);
  return snow.adminView();
}));

// ---------- everyone ----------

// GET /api/snow?page=/events: the builds on a page.
router.get('/', optionalAuth, handle((req) => snow.onPage(req.query.page, req.user)));

// POST /api/snow { page, box, at, balls }
router.post('/', protect, limit, handle((req) => snow.create(req.user, req.body)));
router.post('/:id/balls', protect, limit, handle((req) => snow.add(req.user, req.params.id, req.body))); // anyone's
router.put('/:id', protect, limit, handle((req) => snow.replace(req.user, req.params.id, req.body))); // my own
router.delete('/:id', protect, limit, handle((req) => snow.remove(req.user, req.params.id, isAdmin(req.user))));

module.exports = router;
