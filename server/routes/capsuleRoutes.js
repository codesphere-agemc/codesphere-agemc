// The time capsule and the wish lanterns (/capsule). See utils/capsule.js.
const express = require('express');
const { isValidObjectId } = require('mongoose');
const { protect, adminOnly, optionalAuth, isAdmin } = require('../middleware/authMiddleware');
const { createLimiter } = require('../utils/rateLimit');
const capsule = require('../utils/capsule');

const router = express.Router();
const limit = createLimiter({ windowMs: 10 * 60 * 1000, max: 20 });

const handle = (work, message = 'Could not open the time capsule.') => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    return res.json(await work(req));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    // Never the whole error: it can carry what was being saved, such as a letter.
    console.error('Time capsule error:', error.name, error.code || '');
    return res.status(500).json({ message });
  }
};
const SAVE = 'Could not save that. Try again.';

// GET /api/capsule: the wishes, and my own letter and wish.
router.get('/', optionalAuth, handle((req) => capsule.capsule(req.user, isAdmin(req.user))));

// GET /api/capsule/status: for the invitations on other pages.
router.get('/status', handle(async () => ({ enabled: await capsule.isEnabled(), writing: capsule.writing() })));

// My letter and my wish. Each answers with both, as they are now.
router.post('/letter', protect, limit, handle((req) => capsule.sealLetter(req.user, req.body?.text), SAVE));
router.delete('/letter', protect, limit, handle((req) => capsule.discardLetter(req.user), SAVE));
router.post('/wish', protect, limit, handle((req) => capsule.sendWish(req.user, req.body?.text), SAVE));
router.delete('/wish', protect, limit, handle((req) => capsule.takeBackWish(req.user), SAVE));

// ---------- admin ----------

router.get('/admin', protect, adminOnly, handle(() => capsule.adminView()));

// PUT /api/capsule/admin { enabled }
router.put('/admin', protect, adminOnly, handle(async (req) => {
  if (typeof req.body?.enabled !== 'boolean') throw Object.assign(new Error('Send enabled as true or false.'), { status: 400 });
  await capsule.setEnabled(req.body.enabled, req.user._id);
  return capsule.adminView();
}, SAVE));

// PUT /api/capsule/admin/wishes/:id { removed }
router.put('/admin/wishes/:id', protect, adminOnly, handle(async (req) => {
  const found = typeof req.body?.removed === 'boolean' && isValidObjectId(req.params.id) && await capsule.setRemoved(req.params.id, req.body.removed);
  if (!found) throw Object.assign(new Error('That wish is no longer there.'), { status: 404 });
  return capsule.adminView();
}, SAVE));

module.exports = router;
