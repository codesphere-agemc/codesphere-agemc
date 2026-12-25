const crypto = require('crypto');
const express = require('express');
const DeviceToken = require('../models/DeviceToken');
const AppRelease = require('../models/AppRelease');
const { protect } = require('../middleware/authMiddleware');
const { latestAndroidRelease, publicRelease } = require('../utils/appRelease');
const { pushToAllDevices } = require('../utils/push');

const router = express.Router();

// GET /api/app/android: the latest APK (version, link, size, notes) for the
// app's "Update available" card and the /app download page.
router.get('/android', async (req, res) => {
  try {
    const release = publicRelease(await latestAndroidRelease());
    if (!release) return res.status(404).json({ message: 'The Android app has not been released yet.' });
    res.set('Cache-Control', 'public, max-age=300');
    return res.json(release);
  } catch (error) {
    return res.status(503).json({ message: 'Could not check for app updates right now.' });
  }
});

const sameSecret = (given, expected) => {
  const a = Buffer.from(String(given || ''));
  const b = Buffer.from(String(expected || ''));
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
};

// POST /api/app/released (header X-Release-Secret: APP_RELEASE_SECRET): called
// by the release workflow after a new APK is published. Tells every phone
// once per version.
router.post('/released', async (req, res) => {
  if (!process.env.APP_RELEASE_SECRET || !sameSecret(req.get('x-release-secret'), process.env.APP_RELEASE_SECRET)) {
    return res.status(401).json({ message: 'Not allowed.' });
  }
  try {
    const release = await latestAndroidRelease({ fresh: true });
    if (!release) return res.status(404).json({ message: 'No published app release found.' });
    try {
      await AppRelease.create({ versionCode: release.versionCode, versionName: release.versionName });
    } catch (error) {
      if (error.code === 11000) return res.json({ versionCode: release.versionCode, already: true, pushed: 0 });
      throw error;
    }
    const result = await pushToAllDevices({
      type: 'app-update',
      title: `CodeSphere ${release.versionName} is out`,
      body: 'Open the app and tap Update to get the new version.',
      link: '/app',
    });
    await AppRelease.updateOne({ versionCode: release.versionCode }, { $set: { notifiedDevices: result.sent || 0 } });
    return res.json({ versionCode: release.versionCode, pushed: result.sent || 0 });
  } catch (error) {
    console.error('App released hook error:', error);
    return res.status(500).json({ message: 'Could not announce the release.' });
  }
});

const cleanToken = (value) => String(value || '').trim().slice(0, 4096);

// POST /api/app/devices { token, platform, appVersion }: this phone may get
// push notifications for the signed-in member.
router.post('/devices', protect, async (req, res) => {
  const token = cleanToken(req.body?.token);
  if (token.length < 20) return res.status(400).json({ message: 'A device token is required.' });
  try {
    await DeviceToken.updateOne(
      { token },
      {
        $set: {
          user: req.user._id,
          platform: req.body?.platform === 'ios' ? 'ios' : 'android',
          appVersion: String(req.body?.appVersion || '').slice(0, 40),
          lastSeenAt: new Date(),
        },
      },
      { upsert: true },
    );
    return res.json({ ok: true });
  } catch (error) {
    console.error('Device register error:', error);
    return res.status(500).json({ message: 'Could not turn on notifications for this phone.' });
  }
});

// DELETE /api/app/devices { token }: signing out stops push to this phone.
router.delete('/devices', protect, async (req, res) => {
  const token = cleanToken(req.body?.token);
  if (!token) return res.status(400).json({ message: 'A device token is required.' });
  await DeviceToken.deleteOne({ token, user: req.user._id }).catch(() => {});
  return res.json({ ok: true });
});

module.exports = router;
