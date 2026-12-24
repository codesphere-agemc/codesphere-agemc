const express = require('express');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { getThemeConfig, saveThemeConfig } = require('../utils/themeVersions');

const router = express.Router();

// Which site versions visitors may switch to, and which one first-time
// visitors get. Public: the navbar switch reads it before anyone signs in.
router.get('/themes', async (req, res) => {
  try {
    const { active, defaultVersion, updatedAt } = await getThemeConfig();
    res.set('Cache-Control', 'no-cache');
    return res.json({ active, defaultVersion, updatedAt });
  } catch (error) {
    console.error('Theme versions failed to load:', error);
    return res.status(500).json({ message: 'Could not load the site versions.' });
  }
});

// Admin: turn versions on or off for everyone, and pick the first-visit default.
router.put('/themes', protect, adminOnly, async (req, res) => {
  try {
    const { error, config } = await saveThemeConfig(req.body, req.user._id);
    if (error) return res.status(400).json({ message: error });
    return res.json(config);
  } catch (err) {
    console.error('Theme versions failed to save:', err);
    return res.status(500).json({ message: 'Could not save the site versions.' });
  }
});

module.exports = router;
