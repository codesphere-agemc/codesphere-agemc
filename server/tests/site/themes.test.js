// Site versions (navbar look switch): public list of active versions, and the
// admin-only controller that turns them on or off.
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const Admin = require(path.join(SERVER, 'models/Admin'));
  const User = require(path.join(SERVER, 'models/User'));

  const admin = await Admin.collection.insertOne({ name: 'Ada', email: 'ada@x.com', role: 'admin' });
  const student = await User.collection.insertOne({ name: 'Sam', email: 'sam@x.com', role: 'user' });
  const tokens = {
    admin: jwt.sign({ id: String(admin.insertedId) }, 'test-secret'),
    student: jwt.sign({ id: String(student.insertedId) }, 'test-secret'),
  };

  const app = express();
  app.use(express.json());
  app.use('/api/site', require(path.join(SERVER, 'routes/siteRoutes')));
  const server = app.listen(0);
  const call = async (method, url, body, who) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${tokens[who]}` } : {}) },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };

  let r = await call('GET', '/site/themes');
  check('before any save: Default and Christmas are live, Winter is admin-only', r.status === 200
    && JSON.stringify(r.data.active) === '["default","christmas"]' && r.data.defaultVersion === 'christmas', JSON.stringify(r.data));

  r = await call('PUT', '/site/themes', { active: ['default', 'christmas', 'winter'] });
  check('guests cannot change versions', r.status === 401);
  r = await call('PUT', '/site/themes', { active: ['default', 'christmas', 'winter'] }, 'student');
  check('students cannot change versions', r.status === 403);

  r = await call('PUT', '/site/themes', { active: ['winter', 'default'], defaultVersion: 'winter' }, 'admin');
  check('admin turns Winter on and Christmas off', r.status === 200 && JSON.stringify(r.data.active) === '["default","winter"]' && r.data.defaultVersion === 'winter', JSON.stringify(r.data));
  r = await call('GET', '/site/themes');
  check('everyone now gets the active list', JSON.stringify(r.data.active) === '["default","winter"]' && r.data.defaultVersion === 'winter');

  r = await call('PUT', '/site/themes', { active: [] }, 'admin');
  check('at least one version must stay active', r.status === 400);
  r = await call('PUT', '/site/themes', { active: ['default', 'halloween'] }, 'admin');
  check('unknown versions are refused', r.status === 400 && /halloween/.test(r.data.message));
  r = await call('PUT', '/site/themes', { active: ['default'], defaultVersion: 'winter' }, 'admin');
  check('first-visit default must be active', r.status === 400);
  r = await call('PUT', '/site/themes', { active: ['christmas'] }, 'admin');
  check('default follows the only active version when not given', r.status === 200 && r.data.defaultVersion === 'christmas');
  r = await call('GET', '/site/themes');
  check('refused saves changed nothing after the last good one', JSON.stringify(r.data.active) === '["christmas"]');

  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
