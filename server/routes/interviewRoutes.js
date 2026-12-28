// Interview experiences (/interviews). The rules are in utils/interviews.js.
const express = require('express');
const mongoose = require('mongoose');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { handle, memberOnly } = require('../utils/handle');
const { createLimiter } = require('../utils/rateLimit');
const interviews = require('../utils/interviews');

const router = express.Router();
const writeLimiter = createLimiter({ windowMs: 60 * 60 * 1000, max: 20 });
const markLimiter = createLimiter({ windowMs: 60 * 1000, max: 30 });

router.param('id', (req, res, next, id) => (mongoose.isValidObjectId(id) ? next() : res.status(404).json({ message: 'This interview experience could not be found.' })));
router.use(protect);

router.get('/', handle('Could not load the experiences.', (req) => interviews.list(req.query, req.user)));
router.get('/mine', memberOnly, handle('Could not load your experiences.', (req) => interviews.mine(req.user)));
router.post('/', memberOnly, writeLimiter, handle('Could not send it. Try again.', (req) => interviews.create(req.body || {}, req.user)));

router.get('/admin', adminOnly, handle('Could not load the experiences.', (req) => interviews.adminList(req.query.status)));
// PATCH /api/interviews/admin/:id { status: published | returned, note, edits }
router.patch('/admin/:id', adminOnly, handle('Could not save that. Try again.', (req) => interviews.review(req.params.id, req.body || {}, req.user)));

router.get('/:id', handle('Could not load this experience.', (req) => interviews.one(req.params.id, req.user)));
router.put('/:id', memberOnly, writeLimiter, handle('Could not save it. Try again.', (req) => interviews.change(req.params.id, req.body || {}, req.user)));
router.delete('/:id', handle('Could not remove it. Try again.', (req) => interviews.remove(req.params.id, req.user)));
router.post('/:id/helpful', memberOnly, markLimiter, handle('Could not save that. Try again.', (req) => interviews.setHelpful(req.params.id, req.body?.helpful !== false, req.user)));

module.exports = router;
