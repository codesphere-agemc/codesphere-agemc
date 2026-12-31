// The alumni page (/alumni). The rules are in utils/alumni.js.
const express = require('express');
const mongoose = require('mongoose');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { handle, memberOnly } = require('../utils/handle');
const { createLimiter } = require('../utils/rateLimit');
const alumni = require('../utils/alumni');

const router = express.Router();
const limiter = createLimiter({ windowMs: 60 * 60 * 1000, max: 40, message: 'That’s a lot of changes. Try again later.' });

router.param('id', (req, res, next, id) => (mongoose.isValidObjectId(id) ? next() : res.status(404).json({ message: 'This is no longer there.' })));
router.use(protect);

router.get('/', handle('Could not load the alumni page.', (req) => alumni.list(req.user)));

// The member's own place: { graduationYear, about }, then { company, role, city, advice, open }.
router.post('/me', memberOnly, limiter, handle('Could not send it. Try again.', (req) => alumni.request(req.body || {}, req.user)));
router.put('/me', memberOnly, limiter, handle('Could not save it. Try again.', (req) => alumni.setDetails(req.body || {}, req.user)));
router.delete('/me', memberOnly, handle('Could not take it back. Try again.', (req) => alumni.withdraw(req.user)));

router.get('/admin', adminOnly, handle('Could not load the requests.', (req) => alumni.adminList(req.query.status)));
// PATCH /api/alumni/admin/:id { status: confirmed | declined, reason, edits }
router.patch('/admin/:id', adminOnly, handle('Could not save that. Try again.', (req) => alumni.decide(req.params.id, req.body || {}, req.user)));

router.get('/questions', memberOnly, handle('Could not load your questions.', (req) => alumni.questions(req.user)));
router.put('/questions/:id', memberOnly, limiter, handle('Could not send your answer. Try again.', (req) => alumni.answer(req.params.id, req.body || {}, req.user))); // { answer, public }
router.post('/questions/:id/decline', memberOnly, handle('Could not save that. Try again.', (req) => alumni.decline(req.params.id, req.user)));
router.delete('/questions/:id', handle('Could not remove it. Try again.', (req) => alumni.removeQuestion(req.params.id, req.user)));

// POST /api/alumni/:id/questions { text }: id is the alum's user id.
router.post('/:id/questions', memberOnly, limiter, handle('Could not send your question. Try again.', (req) => alumni.ask(req.params.id, req.body || {}, req.user)));

module.exports = router;
