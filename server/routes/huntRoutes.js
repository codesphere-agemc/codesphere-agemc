// The Lost Commit treasure hunt (/hunt). See utils/hunt.js.
const express = require('express');
const { protect, adminOnly, optionalAuth, isAdmin } = require('../middleware/authMiddleware');
const { createLimiter } = require('../utils/rateLimit');
const hunt = require('../utils/hunt');

const router = express.Router();
const answerLimiter = createLimiter({ windowMs: 60 * 1000, max: 20, message: 'That’s a lot of answers. Try again in a minute.' });

// ?preview=1 lets an admin play every clue early. Nothing is saved.
const optionsOf = (req) => ({
  now: Date.now(),
  preview: String(req.query.preview || req.body?.preview || '') === '1' && isAdmin(req.user),
});

const handle = (message, work) => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const result = await work(req);
    const { status, ...body } = result;
    return res.status(status || 200).json(body);
  } catch (error) {
    console.error('Hunt error:', error);
    return res.status(500).json({ message });
  }
};

router.get('/', optionalAuth, handle('Could not load the hunt.', (req) => hunt.overview(req.user, optionsOf(req))));

// GET /api/hunt/here?path=/forum -> { day } when a clue hides on that page.
router.get('/here', protect, handle('Could not look here.', async (req) => ({ day: await hunt.hiddenHere(req.user, req.query.path, optionsOf(req)) })));

// POST /api/hunt/open { day, path }
router.post('/open', protect, handle('Could not open the clue.', (req) => hunt.openClue(req.user, req.body || {}, optionsOf(req))));

// POST /api/hunt/answer { day, answer }
router.post('/answer', protect, answerLimiter, handle('Could not check that answer. Try again.', (req) => hunt.answer(req.user, req.body || {}, optionsOf(req))));

// GET /api/hunt/certificate/7KQ2M-9XWTR: open to anyone who has the code.
router.get('/certificate/:code', optionalAuth, handle('Could not load the certificate.', (req) => hunt.certificate(req.params.code, req.user)));

// ---------- admin ----------

router.get('/admin', protect, adminOnly, handle('Could not load the hunt.', (req) => hunt.adminView(req.user._id)));

// PUT /api/hunt/admin { enabled?, clues? }
router.put('/admin', protect, adminOnly, handle('Could not save the hunt.', async (req) => {
  const { enabled, clues } = req.body || {};
  const changes = {};
  if (clues !== undefined) {
    const read = hunt.readClues(clues);
    if (read.error) return { status: 400, message: read.error };
    changes.clues = read.clues;
  }
  if (enabled !== undefined) {
    if (typeof enabled !== 'boolean') return { status: 400, message: 'Send enabled as true or false.' };
    if (enabled && !changes.clues && !(await hunt.getHunt()).clues.length) return { status: 400, message: 'Upload the clues first.' };
    changes.enabled = enabled;
  }
  await hunt.saveHunt(changes, req.user._id);
  return hunt.adminView(req.user._id);
}));

module.exports = router;
