// Web Push: notifications on phones and computers through the browser's own
// permission. No Firebase project or other account is needed. The server signs
// each message with a key pair that it makes once and keeps in the database
// (SiteSetting "webPushKeys"). Changing the keys turns notifications off on
// every device until its owner opens the site again.
const SiteSetting = require('../models/SiteSetting');

const KEY = 'webPushKeys';
const DAY_SECONDS = 24 * 60 * 60;
// Only the browsers' own push services: the address comes from the client, and
// the server must not be made to call any other host.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
];

let keysPromise = null;
let transport = null; // tests replace the network call
let retryAfterMs = 3000;

// web-push is an ES module, so it is loaded with import().
const library = () => import('web-push').then((m) => m.default || m);

async function loadKeys() {
  let doc = await SiteSetting.findOne({ key: KEY }).lean();
  if (!doc) {
    const fresh = (await library()).generateVAPIDKeys();
    try {
      // $setOnInsert: if two servers start together, both use the first pair.
      await SiteSetting.updateOne({ key: KEY }, { $setOnInsert: { value: fresh } }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    doc = await SiteSetting.findOne({ key: KEY }).lean();
  }
  return doc.value;
}

function getKeys() {
  if (!keysPromise) {
    keysPromise = loadKeys().catch((error) => {
      keysPromise = null; // try again next time
      throw error;
    });
  }
  return keysPromise;
}

const getPublicKey = async () => (await getKeys()).publicKey;

function isPushEndpoint(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

/**
 * Send one notification to one browser. Resolves 'sent', 'invalid' (permission
 * was removed, delete the row) or 'failed'. Never throws.
 */
async function sendToBrowser(subscription, message, retry = true) {
  const { title, body = '', link = '', type = '' } = message;
  try {
    const payload = JSON.stringify({
      title: String(title).slice(0, 200),
      body: String(body).slice(0, 400),
      link: String(link || '').slice(0, 500),
      type: String(type || ''),
    });
    const target = { endpoint: subscription.endpoint, keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } };
    if (transport) return await transport(target, payload);
    const [webpush, keys] = await Promise.all([library(), getKeys()]);
    const site = process.env.CLIENT_URL || '';
    await webpush.sendNotification(target, payload, {
      vapidDetails: {
        subject: site.startsWith('https://') ? site : 'https://codesphereagemc.vercel.app',
        publicKey: keys.publicKey,
        privateKey: keys.privateKey,
      },
      TTL: DAY_SECONDS, // a phone that is off gets it within a day, or not at all
      urgency: 'high',
      timeout: 15000,
    });
    return 'sent';
  } catch (error) {
    if (error.statusCode === 404 || error.statusCode === 410) return 'invalid';
    // The push service was busy: once more, shortly after.
    if (retry && (error.statusCode === 429 || error.statusCode >= 500)) {
      await new Promise((resolve) => { setTimeout(resolve, retryAfterMs); });
      return sendToBrowser(subscription, message, false);
    }
    console.error('Web push failed:', error.statusCode || '', String(error.body || error.message).slice(0, 200));
    return 'failed';
  }
}

function setWebPushTransportForTests(fn, wait = 3000) {
  transport = fn;
  retryAfterMs = wait;
}

module.exports = { getPublicKey, isPushEndpoint, sendToBrowser, setWebPushTransportForTests };
