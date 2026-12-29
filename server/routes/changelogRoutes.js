// The 2026 changelog (/2026). See utils/changelog.js.
const express = require('express');
const { protect, adminOnly, optionalAuth, isAdmin } = require('../middleware/authMiddleware');
const { isEnabled, setEnabled, changelog } = require('../utils/changelog');

const router = express.Router();

const handle = (work) => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    return res.json(await work(req));
  } catch (error) {
    console.error('Changelog error:', error);
    return res.status(500).json({ message: 'Could not load the 2026 changelog.' });
  }
};

// GET /api/changelog: my 2026 and the club's. Admins can look before it is on.
router.get('/', optionalAuth, handle(async (req) => {
  const enabled = await isEnabled();
  if (!enabled && !isAdmin(req.user)) return { open: false };
  return { open: true, enabled, ...(await changelog(req.user)) };
}));

// GET /api/changelog/status: is it on? For the invitation on the home page.
router.get('/status', handle(async () => ({ enabled: await isEnabled() })));

// PUT /api/changelog/admin { enabled }
router.put('/admin', protect, adminOnly, async (req, res) => {
  if (typeof req.body?.enabled !== 'boolean') return res.status(400).json({ message: 'Send enabled as true or false.' });
  try {
    await setEnabled(req.body.enabled, req.user._id);
    return res.json({ enabled: req.body.enabled });
  } catch (error) {
    console.error('Changelog error:', error);
    return res.status(500).json({ message: 'Could not save that. Try again.' });
  }
});

module.exports = router;
