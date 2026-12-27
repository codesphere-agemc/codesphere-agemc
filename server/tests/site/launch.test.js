// New Year launch: who can see it, midnight, shared fireworks, rehearsals.
const path = require('path');
const http = require('http');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && extra !== '' ? `  (${extra})` : ''}`); };
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const Admin = require(path.join(SERVER, 'models/Admin'));
  const User = require(path.join(SERVER, 'models/User'));
  const SiteSetting = require(path.join(SERVER, 'models/SiteSetting'));
  const LaunchShow = require(path.join(SERVER, 'models/LaunchShow'));
  const launch = require(path.join(SERVER, 'utils/launch'));

  const admin = await Admin.collection.insertOne({ name: 'Ada', email: 'ada@x.com', role: 'admin' });
  const tokens = { admin: jwt.sign({ id: String(admin.insertedId) }, 'test-secret') };
  for (let i = 0; i < 15; i += 1) {
    const u = await User.collection.insertOne({ name: `Member${i} Das`, username: `m-${i}`, email: `m${i}@x.com`, role: 'user' });
    tokens[`m${i}`] = jwt.sign({ id: String(u.insertedId) }, 'test-secret');
  }

  const app = express();
  app.use(express.json());
  app.use('/api/launch', require(path.join(SERVER, 'routes/launchRoutes')));
  app.use('/api/realtime', require(path.join(SERVER, 'routes/realtimeRoutes')));
  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  const call = async (method, url, body, who) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${tokens[who]}` } : {}) },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  // A viewer: collects the stream's events.
  const watch = (query = '') => new Promise((resolve) => {
    const events = [];
    const r = http.get(`${base}/realtime/launch${query}`, (res) => {
      let buffer = '';
      res.on('data', (d) => {
        buffer += d;
        const parts = buffer.split('\n\n');
        buffer = parts.pop();
        parts.forEach((p) => { const m = /^event: (\w+)\ndata: (.*)$/s.exec(p); if (m) events.push({ event: m[1], data: JSON.parse(m[2]) }); });
      });
      res.on('error', () => {});
      resolve({ status: res.statusCode, events, close: () => r.destroy() });
    });
    r.on('error', () => {});
  });

  // ---------- off by default ----------
  let r = await call('GET', '/launch');
  check('off by default: guests see nothing about it', r.status === 200 && r.data.open === false && r.data.at === undefined && Math.abs(r.data.now - Date.now()) < 2000, JSON.stringify(r.data));
  r = await call('GET', '/launch', null, 'admin');
  check('admins can open it while it is off', r.data.open && r.data.at === Date.parse('2026-12-31T18:30:00Z'), JSON.stringify(r.data));
  let v = await watch();
  check('no live stream while it is off', v.status === 204);
  v.close();
  r = await call('PUT', '/launch/admin', { enabled: true });
  check('guests cannot turn it on', r.status === 401);
  r = await call('PUT', '/launch/admin', { enabled: true }, 'm0');
  check('members cannot turn it on', r.status === 403);
  r = await call('GET', '/launch/admin', null, 'm0');
  check('members cannot read the settings (rehearsal link)', r.status === 403);
  r = await call('PUT', '/launch/admin', { enabled: 'yes' }, 'admin');
  check('only true or false is accepted', r.status === 400);

  // ---------- on, before midnight ----------
  r = await call('PUT', '/launch/admin', { enabled: true }, 'admin');
  check('admin turns it on', r.status === 200 && r.data.enabled && r.data.fireworks);
  r = await call('GET', '/launch');
  check('now everyone sees it', r.data.open && !r.data.rehearsal);
  r = await call('POST', '/launch/fireworks', { style: 'ring' });
  check('guests cannot launch fireworks', r.status === 401);
  const main = await launch.openShow(null);
  const user = (n) => ({ _id: `u${n}`, name: `Main${n}` });
  const midnight = launch.LAUNCH_AT.getTime();
  r = await launch.launchFirework(main, user(1), {}, midnight - 1);
  check('not one millisecond before midnight', r.status === 409 && /midnight/.test(r.message));
  r = await launch.launchFirework(main, user(1), {}, launch.ENDS_AT.getTime() + 1);
  check('closed after 6 January', r.status === 409 && /ended/.test(r.message));

  // ---------- rehearsal ----------
  r = await call('PUT', '/launch/admin', { rehearsalAt: '2020-01-01' }, 'admin');
  check('a rehearsal in the past is refused', r.status === 400);
  r = await call('PUT', '/launch/admin', { rehearsalAt: 'soon' }, 'admin');
  check('a rehearsal needs a real date', r.status === 400);
  r = await call('PUT', '/launch/admin', { rehearsalAt: new Date(Date.now() + 1500).toISOString() }, 'admin');
  const { key } = r.data.rehearsal;
  check('admin gets a private rehearsal link', r.status === 200 && key.length >= 10);
  const q = `?rehearsal=${key}`;
  r = await call('GET', '/launch?rehearsal=wrong');
  check('a wrong link shows nothing', r.data.open === false);
  r = await call('GET', `/launch${q}`);
  check('the link opens the rehearsal with its own midnight', r.data.open && r.data.rehearsal && r.data.at - Date.now() < 2000);

  const guest = await watch(q);
  const second = await watch(q);
  const outside = await watch();
  r = await call('POST', '/launch/fireworks', { rehearsal: key }, 'm0');
  check('rehearsal fireworks also wait for midnight', r.status === 409);
  await wait(1600);
  r = await call('POST', '/launch/fireworks', { rehearsal: key, id: 'abc-1', style: 'ring', x: 0.333, name: 'Someone Else' }, 'm0');
  check('after midnight a member launches one, with their real first name', r.status === 200 && r.data.firework.name === 'Member' && r.data.firework.x === 0.33 && r.data.total === 1, JSON.stringify(r.data));
  r = await call('POST', '/launch/fireworks', { rehearsal: key }, 'm0');
  check('a second one straight away is too soon', r.status === 429 && r.data.retryMs > 0);
  r = await call('POST', '/launch/fireworks', { rehearsal: key, id: '<script>', style: 'evil', x: 'NaN' }, 'm1');
  check('bad input falls back to safe values', r.status === 200 && r.data.firework.style === 'peony' && /^[0-9a-f]{12}$/.test(r.data.firework.id) && r.data.firework.x === 0.5, JSON.stringify(r.data));
  await wait(700);
  const seen = guest.events.filter((e) => e.event === 'fireworks').flatMap((e) => e.data.list);
  check('everyone in the room sees them', seen.length === 2 && seen[0].id === 'abc-1' && second.events.some((e) => e.event === 'fireworks'), JSON.stringify(seen));
  check('nothing but id, name, style and place is sent', JSON.stringify(Object.keys(seen[0]).sort()) === '["id","name","style","x"]');
  check('people on the real page do not', !outside.events.some((e) => e.event === 'fireworks'));

  const before = guest.events.length;
  await Promise.all(Array.from({ length: 13 }, (_, i) => call('POST', '/launch/fireworks', { rehearsal: key }, `m${i + 2}`)));
  await wait(700);
  const batches = guest.events.slice(before).filter((e) => e.event === 'fireworks').map((e) => e.data);
  const shown = batches.reduce((n, b) => n + b.list.length, 0);
  const more = batches.reduce((n, b) => n + b.more, 0);
  check('a crowd is sent in a few batches, none lost', batches.length <= 3 && batches.every((b) => b.list.length <= launch.MAX_NAMED) && shown + more === 13 && batches.at(-1).total === 15, JSON.stringify(batches.map((b) => [b.list.length, b.more, b.total])));

  await wait(1500);
  check('viewers are counted', guest.events.some((e) => e.event === 'watching' && e.data.n === 2), JSON.stringify(guest.events.filter((e) => e.event === 'watching')));
  second.close();
  await wait(2400);
  check('and the count drops when one leaves', guest.events.filter((e) => e.event === 'watching').at(-1).data.n === 1);

  await launch.saveAll();
  const saved = await LaunchShow.findOne({ room: `rehearsal:${key}` }).lean();
  check('the total and names are saved for the replay', saved.fireworks === 15 && saved.names.length === 1 && saved.names[0] === 'Member', JSON.stringify(saved));
  r = await call('GET', `/launch${q}`);
  check('and served', r.data.total === 15 && r.data.names[0] === 'Member');

  // ---------- switches ----------
  r = await call('PUT', '/launch/admin', { fireworks: false }, 'admin');
  check('admin pauses fireworks without closing the page', r.data.enabled && !r.data.fireworks);
  await wait(100);
  check('open pages hear about it', guest.events.at(-1).event === 'config' && guest.events.at(-1).data.fireworks === false);
  r = await call('POST', '/launch/fireworks', { rehearsal: key }, 'm5');
  check('paused fireworks are refused', r.status === 409);
  r = await call('PUT', '/launch/admin', { rehearsalAt: null, fireworks: true }, 'admin');
  check('admin ends the rehearsal', r.data.rehearsal === null);
  r = await call('GET', `/launch${q}`);
  check('the old link stops working', r.data.open === false);
  r = await call('PUT', '/launch/admin', { enabled: false }, 'admin');
  r = await call('GET', '/launch');
  check('turned off again', r.data.open === false);
  check('settings survive a restart', (await SiteSetting.findOne({ key: 'newYearLaunch' }).lean()).value.enabled === false);

  // ---------- names ----------
  const names = [['Arnab Kumar Dey', 'Arnab'], ['Md Rahim Ali', 'Md Rahim'], ['S. Roy', 'S. Roy'], ['অর্ণব দে', 'অর্ণব'], ['<b>Bob</b> X', 'bBobb'], ['', 'Member'], ['12345', 'Member'], ['Abcdefghijklmnopqrstuvwxyz', 'Abcdefghijklmnopqr']];
  names.forEach(([full, want]) => check(`name "${full}" is shown as "${want}"`, launch.displayName(full) === want, launch.displayName(full)));

  [guest, outside].forEach((w) => w.close());
  server.close();
  server.closeAllConnections();
  await mongoose.disconnect();
  await mongo.stop();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
