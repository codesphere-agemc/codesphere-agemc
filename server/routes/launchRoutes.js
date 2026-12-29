// New Year launch (/2027). See utils/launch.js. The live stream is
// GET /api/realtime/launch (realtimeRoutes.js).
const express = require('express');
const { protect, adminOnly, optionalAuth, isAdmin } = require('../middleware/authMiddleware');
const launch = require('../utils/launch');

const router = express.Router();
const fail = (res, error, message) => {
  console.error('New Year launch error:', error);
  return res.status(500).json({ message });
};

// GET /api/launch?rehearsal=: may this visitor see the launch, when is
// midnight, and what time is it here (phones' clocks can be wrong).
router.get('/', optionalAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const show = await launch.openShow(req.query.rehearsal, { admin: isAdmin(req.user) });
    if (!show) return res.json({ open: false, now: Date.now() });
    const [saved, { enabled }] = await Promise.all([launch.savedShow(show.room), launch.getConfig()]);
    return res.json({
      open: true,
      enabled, // open but not enabled: an admin looking early
      at: show.at.getTime(),
      endsAt: show.endsAt.getTime(),
      rehearsal: show.rehearsal,
      fireworks: show.fireworks,
      watching: launch.watching(show.room),
      total: saved.total,
      names: saved.names,
      now: Date.now(),
    });
  } catch (error) {
    return fail(res, error, 'Could not load the New Year launch.');
  }
});

// GET /api/launch/clock: only the time, for a closer match.
router.get('/clock', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ now: Date.now() });
});

// POST /api/launch/fireworks { id, style, x, rehearsal }: my firework, on
// every screen, with my first name.
router.post('/fireworks', protect, async (req, res) => {
  try {
    const show = await launch.openShow(req.body?.rehearsal, { admin: isAdmin(req.user) });
    if (!show) return res.status(404).json({ message: 'The launch isn’t open.' });
    const result = await launch.launchFirework(show, req.user, req.body || {});
    if (result.status) return res.status(result.status).json({ message: result.message, retryMs: result.retryMs });
    return res.json(result);
  } catch (error) {
    return fail(res, error, 'Could not launch that one. Try again.');
  }
});

// ---------- admin ----------

const adminView = async (config) => ({
  enabled: config.enabled,
  fireworks: config.fireworks,
  rehearsal: config.rehearsal,
  at: launch.LAUNCH_AT,
  watching: launch.watching(launch.MAIN),
  total: (await launch.savedShow(launch.MAIN)).total,
});

router.get('/admin', protect, adminOnly, async (req, res) => {
  try {
    return res.json(await adminView(await launch.getConfig()));
  } catch (error) {
    return fail(res, error, 'Could not load the launch settings.');
  }
});

// PUT /api/launch/admin { enabled?, fireworks?, rehearsalAt? (date or null) }
router.put('/admin', protect, adminOnly, async (req, res) => {
  try {
    const { error, config } = await launch.saveConfig(req.body, req.user._id);
    if (error) return res.status(400).json({ message: error });
    return res.json(await adminView(config));
  } catch (error) {
    return fail(res, error, 'Could not save the launch settings.');
  }
});

module.exports = router;
