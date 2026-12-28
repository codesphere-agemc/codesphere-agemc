// Browser notifications (Web Push): key creation, subscribing, notify() reaching
// browsers, the test button, and signing out, with the push service faked.
// Usage (from server/): npm run test:app
process.env.JWT_SECRET = 'test-secret';
delete process.env.FIREBASE_SERVICE_ACCOUNT;
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || extra === '' ? '' : `  (${extra})`}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = require('../../models/User');
  const SiteSetting = require('../../models/SiteSetting');
  const Subscription = require('../../models/WebPushSubscription');
  const { isPushEndpoint, setWebPushTransportForTests } = require('../../utils/webPush');
  const { notify } = require('../../utils/notify');
  await Promise.all([Subscription.init(), SiteSetting.init()]);

  const pushes = [];
  setWebPushTransportForTests(async (target, payload) => {
    pushes.push({ endpoint: target.endpoint, ...JSON.parse(payload) });
    return target.endpoint.includes('dead') ? 'invalid' : 'sent';
  });

  const mk = async (name, extra = {}) => (await User.collection.insertOne({ name, email: `${name.toLowerCase()}@x.com`, role: 'user', ...extra })).insertedId;
  const asha = await mk('Asha');
  const ravi = await mk('Ravi', { mutedNotifications: ['announcement'] });

  const app = express();
  app.use(express.json());
  app.use('/api/notifications', require('../../routes/notificationRoutes'));
  const server = app.listen(0);
  const call = async (method, url, { id, body } = {}) => {
    const res = await fetch(`http://localhost:${server.address().port}/api/notifications${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(id ? { Authorization: `Bearer ${jwt.sign({ id: String(id), userId: String(id), role: 'user' }, 'test-secret')}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const sub = (name) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) } });

  const keys = await Promise.all([call('GET', '/push/key', { id: asha }), call('GET', '/push/key', { id: ravi })]);
  check('one public key for everyone', keys[0].status === 200 && keys[0].json.publicKey?.length > 80 && keys[0].json.publicKey === keys[1].json.publicKey, JSON.stringify(keys));
  check('the private key is never sent', !JSON.stringify(keys).includes((await SiteSetting.findOne({ key: 'webPushKeys' })).value.privateKey));
  check('subscribing needs sign-in', (await call('POST', '/push/subscription', { body: sub('x') })).status === 401);

  for (const bad of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://169.254.169.254/x', 'https://fcm.googleapis.com.evil.com/x', 'https://evil.com/?fcm.googleapis.com', 'https://fcm.googleapis.com:8443/x', 'nonsense']) {
    check(`refused address: ${bad}`, (await call('POST', '/push/subscription', { id: asha, body: { ...sub('x'), endpoint: bad } })).status === 400);
  }
  check('Firefox, Edge and Apple addresses are accepted', ['https://updates.push.services.mozilla.com/a', 'https://wns2-par02p.notify.windows.com/w', 'https://web.push.apple.com/a'].every(isPushEndpoint));
  check('a subscription without keys is refused', (await call('POST', '/push/subscription', { id: asha, body: { endpoint: sub('x').endpoint } })).status === 400);

  await call('POST', '/push/subscription', { id: ravi, body: sub('phone') });
  await call('POST', '/push/subscription', { id: asha, body: sub('phone') });
  const rows = await Subscription.find({ endpoint: sub('phone').endpoint });
  check('a phone belongs to whoever signed in last', rows.length === 1 && String(rows[0].user) === String(asha));
  await call('POST', '/push/subscription', { id: asha, body: sub('dead') });
  await call('POST', '/push/subscription', { id: ravi, body: sub('ravi') });

  await notify([asha, ravi], { type: 'announcement', title: 'Hello', body: 'World', link: '/events' });
  await wait(300);
  const got = pushes.find((p) => p.endpoint.endsWith('/phone'));
  check('notify() reaches the phone without Firebase', got?.title === 'Hello' && got.body === 'World' && got.link === '/events', JSON.stringify(pushes));
  check('a muted type is not pushed', !pushes.some((p) => p.endpoint.endsWith('/ravi')));
  check('dead subscriptions are removed', (await Subscription.countDocuments({ endpoint: /dead/ })) === 0);

  pushes.length = 0;
  const test = await call('POST', '/push/test', { id: asha });
  check('the test goes only to your own devices', test.status === 200 && pushes.length === 1 && pushes[0].endpoint.endsWith('/phone'), JSON.stringify([test, pushes]));

  await call('DELETE', '/push/subscription', { id: ravi, body: { endpoint: sub('phone').endpoint } });
  check('another member cannot turn off your phone', (await Subscription.countDocuments({ endpoint: /phone/ })) === 1);
  await call('DELETE', '/push/subscription', { id: asha, body: { endpoint: sub('phone').endpoint } });
  check('turning off removes the phone', (await Subscription.countDocuments({ endpoint: /phone/ })) === 0);
  check('a test with no device says so', (await call('POST', '/push/test', { id: asha })).status === 502);

  // ---------- quickly, and to everyone ----------
  const { sendToBrowser } = require('../../utils/webPush');
  const { pushToBrowsers } = require('../../utils/push');
  await Subscription.deleteMany({});
  for (let i = 0; i < 100; i += 1) await call('POST', '/push/subscription', { id: asha, body: sub(`many${i}`) });
  const arrived = [];
  const began = Date.now();
  setWebPushTransportForTests(async (target) => {
    await wait(target.endpoint.endsWith('/many0') ? 1500 : 5);
    arrived.push({ endpoint: target.endpoint, after: Date.now() - began });
    return 'sent';
  });
  const all = await pushToBrowsers([asha], { title: 'Hi' });
  check('each of 100 devices once', all.sent === 100 && new Set(arrived.map((a) => a.endpoint)).size === 100, JSON.stringify(all));
  check('one slow phone holds up nobody', arrived.filter((a) => !a.endpoint.endsWith('/many0')).every((a) => a.after < 1200), JSON.stringify(arrived.slice(-3)));
  const tries = async (code) => {
    let n = 0;
    setWebPushTransportForTests(async () => { n += 1; if (n === 1) throw Object.assign(new Error('x'), { statusCode: code }); return 'sent'; }, 10);
    return `${await sendToBrowser(sub('x'), { title: 'Hi' })} ${n}`;
  };
  check('a busy push service is tried once more', await tries(503) === 'sent 2' && await tries(429) === 'sent 2');
  check('other errors are not', await tries(410) === 'invalid 1' && await tries(400) === 'failed 1');

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
