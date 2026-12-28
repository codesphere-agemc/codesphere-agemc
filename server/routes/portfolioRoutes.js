// Public portfolio pages (utils/portfolio.js). Mounted on /api/portfolio.
// The simple projects on a profile are elsewhere, on /api/portfolio-projects.
const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { handle, memberOnly } = require('../utils/handle');
const portfolio = require('../utils/portfolio');
const { createLimiter } = require('../utils/rateLimit');

const router = express.Router();
const FAILED = 'The portfolio did not load. Try again.';
const limitSaves = createLimiter({ windowMs: 10 * 60 * 1000, max: 120 });

router.get('/', handle(FAILED, () => portfolio.listed()));
router.get('/me', protect, memberOnly, handle(FAILED, (req) => portfolio.mine(req.user._id)));
router.get('/me/preview', protect, memberOnly, handle(FAILED, (req) => portfolio.preview(req.user._id)));
router.put('/me', protect, memberOnly, limitSaves, handle('That was not saved. Try again.', (req) => portfolio.save(req.user._id, req.body)));

// Open to everyone. Usernames have at least three letters, so "me" is never one.
router.get('/:username', handle(FAILED, (req) => portfolio.read(req.params.username)));

module.exports = router;
