// Visit tracking (everyone) and the admin Analytics page (admins only).
const express = require('express');
const { protect, adminOnly, optionalAuth } = require('../middleware/authMiddleware');
const { DailyStat } = require('../models/Insight');
const { dateInIndia } = require('../utils/progress');
const { emailQuota } = require('../utils/mailer');
const traffic = require('../utils/traffic');
const insights = require('../utils/insights');

const router = express.Router();

// POST /api/insights/visit { path, ping }: sent by the site on every page change.
router.post('/visit', optionalAuth, (req, res) => {
  // Browsers always send Origin here; most bots and scripts don't.
  if (req.headers.origin) {
    traffic.recordVisit({
      user: req.user,
      ip: String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim(),
      agent: String(req.headers['user-agent'] || '').slice(0, 300),
      path: typeof req.body?.path === 'string' ? req.body.path.slice(0, 200) : '/',
      ping: req.body?.ping === true,
    });
  }
  res.status(204).end();
});

router.use(protect, adminOnly);

const failed = (res, error) => {
  console.error('Analytics error:', error);
  res.status(500).json({ message: 'Unable to load analytics right now.' });
};

// GET /api/insights/summary: the three cards on the admin home page.
router.get('/summary', async (req, res) => {
  try {
    await traffic.flush();
    const [stat, quota, server] = await Promise.all([DailyStat.findById(dateInIndia()).select('members').lean(), emailQuota(), insights.serverInsights()]);
    res.json({ activeToday: stat?.members || 0, online: traffic.onlineNow(), recording: traffic.recording(), quota, status: server.status });
  } catch (error) {
    failed(res, error);
  }
});

// GET /api/insights?days=7|30|90
router.get('/', async (req, res) => {
  try {
    const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    await traffic.flush();
    const [members, emails, server, jobs] = await Promise.all([insights.memberInsights(days), insights.emailInsights(days), insights.serverInsights(), insights.jobInsights()]);
    res.json({ days, today: dateInIndia(), recording: traffic.recording(), keepDays: traffic.KEEP_DAYS, online: traffic.onlineNow(), members, emails, server, jobs });
  } catch (error) {
    failed(res, error);
  }
});

// GET /api/insights/members?day=YYYY-MM-DD, or ?away=1 for members not seen in 14 days
router.get('/members', async (req, res) => {
  try {
    if (req.query.away === '1') return res.json({ items: await insights.membersAway() });
    const day = String(req.query.day || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return res.status(400).json({ message: 'Choose a day.' });
    await traffic.flush();
    return res.json({ items: await insights.membersOn(day) });
  } catch (error) {
    return failed(res, error);
  }
});

module.exports = router;
