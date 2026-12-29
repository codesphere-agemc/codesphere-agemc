// GET /api/search?q=git: the search in the top bar. See utils/search.js.
const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { createLimiter } = require('../utils/rateLimit');
const { search } = require('../utils/search');

const router = express.Router();
const limiter = createLimiter({ windowMs: 60 * 1000, max: 90, message: 'That’s a lot of searches. Try again in a minute.' });

router.get('/', protect, limiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    res.json(await search(req.query.q));
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ message: 'Search isn’t working right now. Try again.' });
  }
});

module.exports = router;
