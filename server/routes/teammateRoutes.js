// Find a teammate, on hackathons and in Project Hub. The rules are in utils/teammates.js.
const express = require('express');
const mongoose = require('mongoose');
const { protect } = require('../middleware/authMiddleware');
const { handle, memberOnly } = require('../utils/handle');
const { createLimiter } = require('../utils/rateLimit');
const teammates = require('../utils/teammates');

const router = express.Router();
const limiter = createLimiter({ windowMs: 60 * 60 * 1000, max: 40, message: 'That’s a lot of changes. Try again later.' });

router.param('id', (req, res, next, id) => (mongoose.isValidObjectId(id) ? next() : res.status(404).json({ message: 'This post is no longer there.' })));
router.use(protect);

// GET /api/teammates?hackathon=slug, or Project Hub's posts without it
router.get('/', handle('Could not load the posts.', (req) => teammates.list(req.query, req.user)));
// POST /api/teammates { text, hackathon: slug } or { text, project: id } or { text }
router.post('/', memberOnly, limiter, handle('Could not post it. Try again.', (req) => teammates.post(req.body || {}, req.user)));
router.delete('/:id', handle('Could not remove it. Try again.', (req) => teammates.remove(req.params.id, req.user)));
router.post('/:id/ask', memberOnly, limiter, handle('Could not send it. Try again.', (req) => teammates.ask(req.params.id, req.body || {}, req.user)));
router.delete('/:id/ask', memberOnly, handle('Could not take it back. Try again.', (req) => teammates.takeBack(req.params.id, req.user)));
router.post('/:id/answer', memberOnly, handle('Could not save that. Try again.', (req) => teammates.answer(req.params.id, req.body || {}, req.user)));

module.exports = router;
