// Android app endpoints and push: latest APK info, the release hook (one push
// per version), device registration, and notify() reaching phones, with
// Firebase and GitHub faked. Usage (from server/): npm run test:app
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
process.env.APP_RELEASE_SECRET = 'release-secret-123';
process.env.APP_MIN_VERSION_CODE = '2';
process.env.OPEN_SOURCE_OFFLINE = '1';
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = require(path.join(SERVER, 'models/User'));
  const DeviceToken = require(path.join(SERVER, 'models/DeviceToken'));
  const { setFcmTransportForTests } = require(path.join(SERVER, 'utils/fcm'));
  const { setReleaseForTests } = require(path.join(SERVER, 'utils/appRelease'));
  const { notify } = require(path.join(SERVER, 'utils/notify'));

  const pushes = [];
  setFcmTransportForTests(async (message) => {
    pushes.push(message);
    return message.token.startsWith('dead-') ? 'invalid' : 'sent';
  });

  const mk = async (name, extra = {}) => (await User.collection.insertOne({ name, email: `${name.toLowerCase()}@x.com`, role: 'user', ...extra })).insertedId;
  const asha = await mk('Asha');
  const ravi = await mk('Ravi', { mutedNotifications: ['announcement'] });

  const app = express();
  app.use(express.json());
  app.use('/api/app', require(path.join(SERVER, 'routes/appRoutes')));
  const server = app.listen(0);
  const call = async (method, url, { id, body, headers = {} } = {}) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(id ? { Authorization: `Bearer ${jwt.sign({ id: String(id) }, 'test-secret')}` } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };

  // Latest APK.
  setReleaseForTests(null);
  check('no release yet: 404', (await call('GET', '/app/android')).status === 404);
  setReleaseForTests({ versionCode: 3, versionName: '1.2.0', sizeBytes: 6 * 1024 * 1024, sha256: 'abc', apkUrl: 'https://github.com/x/releases/download/app-v1.2.0/CodeSphere.apk', notes: 'Faster.', publishedAt: '2027-01-01T00:00:00Z' });
  const latest = await call('GET', '/app/android');
  check('latest release is served with size and minimum version', latest.status === 200 && latest.json.versionCode === 3 && latest.json.sizeMb === 6 && latest.json.minVersionCode === 2 && /releases\/latest\/download\/CodeSphere\.apk$/.test(latest.json.latestUrl), JSON.stringify(latest.json));

  // Devices.
  check('registering needs sign-in', (await call('POST', '/app/devices', { body: { token: 'x'.repeat(40) } })).status === 401);
  check('a too-short token is refused', (await call('POST', '/app/devices', { id: asha, body: { token: 'short' } })).status === 400);
  const tokenA = `tok-asha-${'a'.repeat(30)}`;
  await call('POST', '/app/devices', { id: asha, body: { token: tokenA, appVersion: '1.0.0' } });
  await call('POST', '/app/devices', { id: asha, body: { token: tokenA, appVersion: '1.1.0' } });
  check('the same phone registers once', (await DeviceToken.countDocuments({ token: tokenA })) === 1);
  await call('POST', '/app/devices', { id: ravi, body: { token: tokenA } });
  check('a phone moves to whoever signed in last', String((await DeviceToken.findOne({ token: tokenA })).user) === String(ravi));
  await call('POST', '/app/devices', { id: asha, body: { token: tokenA } });
  const tokenR = `tok-ravi-${'r'.repeat(30)}`;
  await call('POST', '/app/devices', { id: ravi, body: { token: tokenR } });
  await DeviceToken.create({ user: asha, token: `dead-${'d'.repeat(30)}` });

  // notify() also pushes, respects mutes and removes dead tokens.
  await notify([asha, ravi], { type: 'announcement', title: 'Race update', body: 'Hello', link: '/leaderboard#race' });
  await wait(300);
  const tokensPushed = pushes.map((p) => p.token).sort();
  check('notify() pushes to the member\'s phones', tokensPushed.includes(tokenA) && pushes.find((p) => p.token === tokenA)?.data.link === '/leaderboard#race', tokensPushed.join());
  check('a muted type is not pushed', !tokensPushed.includes(tokenR));
  check('dead tokens are removed', (await DeviceToken.countDocuments({ token: /^dead-/ })) === 0);
  pushes.length = 0;
  await notify([ravi], { type: 'forum-reply', title: 'Reply' });
  await wait(300);
  check('an unmuted type reaches the phone', pushes.length === 1 && pushes[0].token === tokenR && pushes[0].android.notification.channel_id === 'updates');

  // Release hook.
  pushes.length = 0;
  check('release hook needs the secret', (await call('POST', '/app/released', { headers: { 'X-Release-Secret': 'wrong' } })).status === 401);
  const released = await call('POST', '/app/released', { headers: { 'X-Release-Secret': 'release-secret-123' } });
  check('a new release is pushed to every phone', released.status === 200 && released.json.pushed === 2 && pushes.every((p) => p.data.type === 'app-update' && /1\.2\.0/.test(p.notification.title)), JSON.stringify(released.json));
  const again = await call('POST', '/app/released', { headers: { 'X-Release-Secret': 'release-secret-123' } });
  check('the same release is never pushed twice', again.json?.already === true && pushes.length === 2, JSON.stringify(again.json));

  // Sign-out.
  await call('DELETE', '/app/devices', { id: ravi, body: { token: tokenA } });
  check('another member cannot remove your phone', (await DeviceToken.countDocuments({ token: tokenA })) === 1);
  await call('DELETE', '/app/devices', { id: asha, body: { token: tokenA } });
  check('signing out removes the phone', (await DeviceToken.countDocuments({ token: tokenA })) === 0);

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
