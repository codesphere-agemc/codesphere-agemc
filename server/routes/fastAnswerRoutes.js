// Very fast answers, for admins to check. The rules are in utils/fastAnswers.js.
const express = require('express');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { RULES, fastAnswers, review } = require('../utils/fastAnswers');

const router = express.Router();
router.use(protect, adminOnly);

// GET /api/fast-answers?days=7|30|90
router.get('/', async (req, res) => {
  try {
    const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    return res.json({ days, rules: RULES, ...(await fastAnswers({ days })) });
  } catch (error) {
    console.error('Fast answers error:', error);
    return res.status(500).json({ message: 'Could not load the fast answers.' });
  }
});

// PUT /api/fast-answers/:userId/:day { outcome: 'fine' | 'suspicious' | '', note }: '' takes the decision back.
router.put('/:userId/:day', async (req, res) => {
  try {
    const { status, message } = await review({ userId: req.params.userId, day: req.params.day, outcome: req.body?.outcome, note: req.body?.note, admin: req.user });
    return status ? res.status(status).json({ message }) : res.json({ ok: true });
  } catch (error) {
    console.error('Fast answers review error:', error);
    return res.status(500).json({ message: 'Could not save your decision.' });
  }
});

module.exports = router;
