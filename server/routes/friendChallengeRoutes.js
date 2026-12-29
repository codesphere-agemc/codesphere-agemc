// Challenge a friend (/aptitude/challenge). The rules are in utils/friendChallenges.js.
const express = require('express');
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const { handle, memberOnly } = require('../utils/handle');
const { createLimiter } = require('../utils/rateLimit');
const challenges = require('../utils/friendChallenges');

const router = express.Router();
const limiter = createLimiter({ windowMs: 60 * 1000, max: 20 });

router.get('/', protect, memberOnly, handle('Could not load your challenges.', (req) => challenges.mine(req.user)));
router.get('/topics', handle('Could not load the topics.', () => challenges.topics()));
router.post('/', protect, memberOnly, limiter, handle('Could not start a challenge. Try again.', (req) => challenges.create(req.body?.topic, req.user)));
// Guests see who sent it and what it's about before they sign in.
router.get('/:code', optionalAuth, handle('Could not load this challenge.', (req) => challenges.get(req.params.code, req.user)));
router.post('/:code/start', protect, memberOnly, limiter, handle('Could not start. Try again.', (req) => challenges.start(req.params.code, req.user)));
router.post('/:code/submit', protect, memberOnly, limiter, handle('Could not send your answers. Try again.', (req) => challenges.submit(req.params.code, req.body?.answers, req.user)));

module.exports = router;
