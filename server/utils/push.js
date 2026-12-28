// Push notifications: to browsers that allowed them on the website
// (utils/webPush.js), and to phones with the Android app (utils/fcm.js).
// Called from notify(), so every in-app notification also reaches the phone.
// Never throws; dead tokens are removed.
const DeviceToken = require('../models/DeviceToken');
const WebPushSubscription = require('../models/WebPushSubscription');
const { isPushConfigured, sendToToken } = require('./fcm');
const { sendToBrowser } = require('./webPush');

const CONCURRENCY = 40;

async function sendAll(devices, payload, { Model = DeviceToken, send = (d) => sendToToken(d.token, payload) } = {}) {
  let sent = 0;
  const dead = [];
  // Each worker takes the next device as soon as it's free, so one slow phone
  // doesn't hold up the rest.
  let next = 0;
  const worker = async () => {
    while (next < devices.length) {
      const device = devices[next];
      next += 1;
      const result = await send(device); // eslint-disable-line no-await-in-loop
      if (result === 'sent') sent += 1;
      else if (result === 'invalid') dead.push(device._id);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, devices.length) }, worker));
  if (dead.length) await Model.deleteMany({ _id: { $in: dead } });
  return { sent, removed: dead.length, attempted: devices.length };
}

const uniqueIds = (userIds) => [...new Set((Array.isArray(userIds) ? userIds : [userIds]).map(String))];

async function pushToApps(ids, payload) {
  try {
    if (!isPushConfigured()) return { sent: 0, attempted: 0, skipped: true };
    const devices = await DeviceToken.find({ user: { $in: ids } }).select('_id token').lean();
    return await sendAll(devices, payload);
  } catch (error) {
    console.error('Push error:', error.message);
    return { sent: 0, attempted: 0, failed: true };
  }
}

async function pushToBrowsers(userIds, payload) {
  try {
    const browsers = await WebPushSubscription.find({ user: { $in: uniqueIds(userIds) } }).select('_id endpoint keys').lean();
    return await sendAll(browsers, payload, { Model: WebPushSubscription, send: (b) => sendToBrowser(b, payload) });
  } catch (error) {
    console.error('Web push error:', error.message);
    return { sent: 0, attempted: 0, failed: true };
  }
}

async function pushToUsers(userIds, payload) {
  const ids = uniqueIds(userIds);
  if (!ids.length) return { sent: 0, attempted: 0 };
  const [apps, browsers] = await Promise.all([pushToApps(ids, payload), pushToBrowsers(ids, payload)]);
  return { sent: apps.sent + browsers.sent, attempted: apps.attempted + browsers.attempted };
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

module.exports = { pushToUsers, pushToBrowsers, pushToAllDevices };
