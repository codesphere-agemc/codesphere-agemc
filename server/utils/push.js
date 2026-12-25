// Phone push notifications for members with the Android app (utils/fcm.js).
// Called from notify(), so every in-app notification also reaches the phone.
// Never throws; dead tokens are removed.
const DeviceToken = require('../models/DeviceToken');
const { isPushConfigured, sendToToken } = require('./fcm');

const CONCURRENCY = 10;

async function sendAll(devices, payload) {
  let sent = 0;
  const dead = [];
  for (let i = 0; i < devices.length; i += CONCURRENCY) {
    const batch = devices.slice(i, i + CONCURRENCY);
    const results = await Promise.all(batch.map((d) => sendToToken(d.token, payload)));
    results.forEach((result, k) => {
      if (result === 'sent') sent += 1;
      else if (result === 'invalid') dead.push(batch[k]._id);
    });
  }
  if (dead.length) await DeviceToken.deleteMany({ _id: { $in: dead } });
  return { sent, removed: dead.length, attempted: devices.length };
}

async function pushToUsers(userIds, payload) {
  try {
    if (!isPushConfigured()) return { sent: 0, attempted: 0, skipped: true };
    const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).map(String))];
    if (!ids.length) return { sent: 0, attempted: 0 };
    const devices = await DeviceToken.find({ user: { $in: ids } }).select('_id token').lean();
    return await sendAll(devices, payload);
  } catch (error) {
    console.error('Push error:', error.message);
    return { sent: 0, attempted: 0, failed: true };
  }
}

async function pushToAllDevices(payload) {
  try {
    if (!isPushConfigured()) return { sent: 0, attempted: 0, skipped: true };
    const devices = await DeviceToken.find().select('_id token').lean();
    return await sendAll(devices, payload);
  } catch (error) {
    console.error('Push error:', error.message);
    return { sent: 0, attempted: 0, failed: true };
  }
}

module.exports = { pushToUsers, pushToAllDevices };
