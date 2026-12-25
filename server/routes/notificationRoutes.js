const express = require('express');
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { protect } = require('../middleware/authMiddleware');
const WebPushSubscription = require('../models/WebPushSubscription');
const { MUTABLE_TYPES } = require('../utils/notify');
const { createLimiter } = require('../utils/rateLimit');
const { getPublicKey, isPushEndpoint } = require('../utils/webPush');
const { pushToBrowsers } = require('../utils/push');

const router = express.Router();

// GET /api/notifications?limit=20: latest notifications + unread count.
router.get('/', protect, async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 50);
    const [items, unread] = await Promise.all([
      Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(limit).lean(),
      Notification.countDocuments({ user: req.user._id, read: false }),
    ]);
    res.json({
      items,
      unread,
      muted: req.user.mutedNotifications || [],
      mutable: MUTABLE_TYPES,
    });
  } catch (error) {
    console.error('Notifications error:', error);
    res.status(500).json({ message: 'Could not load notifications.' });
  }
});

// POST /api/notifications/read { ids?: [] }: mark some (or all) as read.
router.post('/read', protect, async (req, res) => {
  try {
    const filter = { user: req.user._id, read: false };
    if (Array.isArray(req.body.ids)) {
      filter._id = { $in: req.body.ids.filter((id) => mongoose.Types.ObjectId.isValid(id)) };
    }
    await Notification.updateMany(filter, { $set: { read: true } });
    res.json({ ok: true });
  } catch (error) {
    console.error('Notifications read error:', error);
    res.status(500).json({ message: 'Could not update notifications.' });
  }
});

// DELETE /api/notifications/:id: delete a single notification for the logged-in user.
router.delete('/:id', protect, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid notification id.' });
    }
    const result = await Notification.deleteOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!result.deletedCount) {
      return res.status(404).json({ message: 'Notification not found.' });
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Notification delete error:', error);
    res.status(500).json({ message: 'Could not delete notification.' });
  }
});

// PUT /api/notifications/preferences { muted?: [] }.
router.put('/preferences', protect, async (req, res) => {
  try {
    const set = {};
    if (Array.isArray(req.body.muted)) {
      set.mutedNotifications = req.body.muted.filter((t) => MUTABLE_TYPES.includes(t));
    }
    await User.updateOne({ _id: req.user._id }, { $set: set });
    res.json({
      muted: set.mutedNotifications || req.user.mutedNotifications || [],
    });
  } catch (error) {
    console.error('Notifications prefs error:', error);
    res.status(500).json({ message: 'Could not save your preferences.' });
  }
});

// --- Notifications on this phone or computer (Web Push) ---

// GET /api/notifications/push/key: the public key a browser needs to subscribe.
router.get('/push/key', protect, async (req, res) => {
  try {
    res.json({ publicKey: await getPublicKey() });
  } catch (error) {
    console.error('Push key error:', error);
    res.status(503).json({ message: 'Phone notifications are not available right now.' });
  }
});

// POST /api/notifications/push/subscription { endpoint, keys: { p256dh, auth } }
router.post('/push/subscription', protect, async (req, res) => {
  const endpoint = req.body?.endpoint;
  const { p256dh, auth } = req.body?.keys || {};
  const isKey = (value) => typeof value === 'string' && /^[\w-]{10,200}={0,2}$/.test(value);
  if (typeof endpoint !== 'string' || endpoint.length > 2000 || !isPushEndpoint(endpoint) || !isKey(p256dh) || !isKey(auth)) {
    return res.status(400).json({ message: 'This browser is not supported for notifications.' });
  }
  try {
    await WebPushSubscription.updateOne(
      { endpoint },
      { $set: { user: req.user._id, keys: { p256dh, auth }, lastSeenAt: new Date() } },
      { upsert: true },
    );
    return res.json({ ok: true });
  } catch (error) {
    console.error('Push subscribe error:', error);
    return res.status(500).json({ message: 'Could not turn on notifications for this device.' });
  }
});

// DELETE /api/notifications/push/subscription { endpoint }: turn off, or sign out.
router.delete('/push/subscription', protect, async (req, res) => {
  const endpoint = req.body?.endpoint;
  if (typeof endpoint !== 'string') return res.status(400).json({ message: 'An endpoint is required.' });
  try {
    await WebPushSubscription.deleteOne({ endpoint, user: req.user._id });
    return res.json({ ok: true });
  } catch (error) {
    console.error('Push unsubscribe error:', error);
    return res.status(500).json({ message: 'Could not turn off notifications for this device.' });
  }
});

// POST /api/notifications/push/test: one test notification to the signed-in
// member's own devices, never to anyone else.
const testLimiter = createLimiter({ windowMs: 10 * 60 * 1000, max: 5 });
router.post('/push/test', protect, testLimiter, async (req, res) => {
  const result = await pushToBrowsers(req.user._id, {
    type: 'test',
    title: 'Notifications are on',
    body: 'You will get CodeSphere updates on this device.',
    link: '/',
  });
  if (!result.sent) {
    return res.status(502).json({ message: 'The test could not be delivered. Turn notifications off and on again, then retry.' });
  }
  return res.json({ sent: result.sent });
});

module.exports = router;
