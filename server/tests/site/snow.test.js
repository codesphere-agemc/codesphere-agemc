// Snow builds: who may add, change and remove, what can't be saved, limits,
// melting, private pages, admins, and deleted accounts.
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
process.env.IMAGEKIT_PRIVATE_KEY = 'x'; // only so the account routes load
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && extra !== '' ? `  (${JSON.stringify(extra)})` : ''}`); };
const id = () => new mongoose.Types.ObjectId();
const realNow = Date.now;

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = require(path.join(SERVER, 'models/User'));
  const SnowBuild = require(path.join(SERVER, 'models/SnowBuild'));
  await SnowBuild.init();
  const [asha, karim, late, admin] = Array.from({ length: 4 }, id);
  await User.collection.insertMany([['Asha Roy', asha], ['Karim Ali', karim], ['Late Sen', late]].map(([name, _id]) => ({ _id, name, username: name.split(' ')[0].toLowerCase(), email: `${_id}@x.com`, role: 'user' })));
  await require(path.join(SERVER, 'models/Admin')).collection.insertOne({ _id: admin, name: 'Ada', email: 'ada@x.com', role: 'admin' });

  const app = express();
  app.use(express.json());
  app.use('/api/snow', require(path.join(SERVER, 'routes/snowRoutes')));
  app.use('/api/users', require(path.join(SERVER, 'routes/userRoutes')));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const token = new Map([asha, karim, late, admin].map((u) => [u, jwt.sign({ id: String(u) }, 'test-secret')]));
  const call = async (method, url, who, body) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${token.get(who)}` } : {}) }, body: body && JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };

  const low = { x: 0, h: 12.2, r: 13 };
  const next = { x: 23.4, h: 12.2, r: 13 };
  const top = { x: 0, h: 35.6, r: 13 };
  const pile = (extra = {}) => ({ page: '/events', box: 'abc123', at: 0.4, balls: [low, top], ...extra });

  // Saving
  check('guests can’t save', (await call('POST', '/snow', null, pile())).status === 401);
  const first = await call('POST', '/snow', asha, pile());
  check('a member can', first.status === 200 && first.mine && first.name === 'Asha' && first.balls.length === 2, first);
  const seen = await call('GET', '/snow?page=/events', karim);
  check('others see it, with a first name', seen.builds.length === 1 && seen.builds[0].name === 'Asha' && !seen.builds[0].mine, seen);
  const guest = await call('GET', '/snow?page=/events');
  check('guests see it without a name', guest.builds.length === 1 && !('name' in guest.builds[0]));
  check('nothing about who is who', !JSON.stringify([seen, guest]).includes(String(asha)));
  check('other pages stay empty', (await call('GET', '/snow?page=/team')).builds.length === 0);

  const bad = {
    'a private page': { page: '/user/settings' }, 'a member’s page': { page: '/user/asha' }, 'an admin page': { page: '/admin' }, 'no page': { page: null },
    'an editor': { page: '/projects/new' }, 'an operator for a box': { box: { $gt: '' } }, 'off the box': { at: 1.4 }, 'one ball': { balls: [low] }, 'no balls': { balls: 'x' },
    'a huge ball': { balls: [low, { ...top, r: 400 }] }, 'text for numbers': { balls: [low, { ...top, x: '0' }] }, 'floating': { balls: [low, { x: 0, h: 90, r: 13 }] },
    'inside each other': { balls: [low, { ...low, x: 2 }] }, 'two piles': { balls: [low, { ...low, x: 120 }] }, 'too many': { balls: Array.from({ length: 25 }, (_, i) => ({ ...low, x: -290 + i * 23.4 })) },
  };
  for (const [label, body] of Object.entries(bad)) check(`refused: ${label}`, (await call('POST', '/snow', karim, pile(body))).status === 400);
  check('refused: listing a private page', (await call('GET', '/snow?page=/user/settings', asha)).status === 400 && (await call('GET', '/snow')).status === 400);

  // Adding, changing, removing
  const added = await call('POST', `/snow/${first.id}/balls`, karim, { balls: [next] });
  check('anyone can add a ball', added.status === 200 && added.balls.length === 3 && added.rev === 2 && !added.mine, added);
  check('not one in mid-air', (await call('POST', `/snow/${first.id}/balls`, karim, { balls: [{ ...low, x: 150 }] })).status === 400);
  check('guests can’t add', (await call('POST', `/snow/${first.id}/balls`, null, { balls: [next] })).status === 401);
  check('others can’t change it', (await call('PUT', `/snow/${first.id}`, karim, { at: 0.5, balls: [low, next] })).status === 403);
  check('others can’t remove it', (await call('DELETE', `/snow/${first.id}`, karim)).status === 403 && await SnowBuild.countDocuments() === 1);
  const both = await Promise.all([{ x: -23.4, h: 12.2, r: 13 }, { x: 46.8, h: 12.2, r: 13 }].map((b, i) => call('POST', `/snow/${first.id}/balls`, [karim, late][i], { balls: [b] })));
  check('two added at the same moment are both kept', both.every((r) => r.status === 200) && (await SnowBuild.findById(first.id)).balls.length === 5, both);
  const changed = await call('PUT', `/snow/${first.id}`, asha, { at: 0.5, balls: [low, next] });
  check('its builder can rearrange it', changed.balls?.length === 2 && changed.at === 0.5, changed);
  check('who added what is remembered', String((await SnowBuild.findById(first.id)).balls[1].by) === String(karim));
  check('unknown builds', (await call('DELETE', '/snow/nope', asha)).status === 404 && (await call('POST', `/snow/${id()}/balls`, asha, { balls: [next] })).status === 404);

  // Limits
  await call('POST', '/snow', asha, pile());
  const race = await Promise.all([1, 2, 3].map(() => call('POST', '/snow', asha, pile())));
  check('three each on a page, even at the same moment', await SnowBuild.countDocuments({ user: asha, page: '/events' }) === 3 && race.filter((r) => r.status === 409).length === 2, race.map((r) => r.status));
  check('three more on another page', (await call('POST', '/snow', asha, pile({ page: '/' }))).status === 200);
  await SnowBuild.insertMany(Array.from({ length: 37 }, () => ({ page: '/events', box: 'abc123', at: 0.1, balls: [low, top], user: id(), name: 'X', meltsAt: new Date(realNow() + 1e6) })));
  check('40 on a page', (await call('POST', '/snow', karim, pile())).status === 409 && (await call('GET', '/snow?page=/events')).builds.length === 40);
  await SnowBuild.deleteMany({ name: 'X' });

  // Melting
  Date.now = () => realNow() + 6 * 86400000;
  await SnowBuild.updateMany({}, { $set: { meltsAt: new Date(realNow() + 7 * 86400000) } });
  const RealDate = Date;
  await call('POST', `/snow/${first.id}/balls`, karim, { balls: [top] });
  const fresh = await SnowBuild.findById(first.id).lean();
  check('a change gives it another week', fresh.meltsAt.getTime() > realNow() + 12.9 * 86400000, fresh.meltsAt);
  Date.now = realNow;
  await SnowBuild.updateMany({ _id: { $ne: first.id } }, { $set: { meltsAt: new RealDate(realNow() - 1000) } });
  const left = await call('GET', '/snow?page=/events');
  check('melted ones are gone at once', left.builds.length === 1 && left.builds[0].id === first.id, left);
  check('and make room', (await call('POST', '/snow', asha, pile())).status === 200);

  // Admins
  check('members can’t open the admin list or turn it off', (await call('GET', '/snow/admin', asha)).status === 403 && (await call('PUT', '/snow/admin', asha, { enabled: false })).status === 403);
  const list = await call('GET', '/snow/admin', admin);
  const row = list.builds.find((b) => b.id === first.id);
  check('admins see the builder and who helped', row?.username === 'asha' && row.helpers.join() === 'karim', row);
  await call('PUT', '/snow/admin', admin, { enabled: false });
  const off = await call('GET', '/snow?page=/events', asha);
  check('turned off: nothing shows and nothing is saved', off.on === false && off.builds.length === 0 && (await call('POST', '/snow', karim, pile())).status === 403);
  await call('PUT', '/snow/admin', admin, { enabled: true });
  check('an admin can remove any build', (await call('DELETE', `/snow/${first.id}`, admin)).removed === true && !(await SnowBuild.exists({ _id: first.id })));

  // Deleting an account
  const theirs = await call('POST', '/snow', late, pile({ page: '/team' }));
  const helped = await call('POST', '/snow', karim, pile({ page: '/team' }));
  await call('POST', `/snow/${helped.id}/balls`, late, { balls: [next] });
  await call('DELETE', '/users/profile', late);
  const rest = await SnowBuild.findById(helped.id).lean();
  check('a deleted account takes its builds, and its name on others', !(await SnowBuild.exists({ _id: theirs.id })) && rest.balls.length === 3 && rest.balls[2].by === null, rest);

  console.log(fails ? `\n${fails} FAILED` : '\nAll snow build checks passed.');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
