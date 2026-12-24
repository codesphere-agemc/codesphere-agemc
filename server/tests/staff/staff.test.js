// Admin staff role: a student given "admin" can use admin endpoints like an
// admin account, can change other staff roles but not the Admin role, and
// loses access on the next request once the role is removed.
// Usage (from server/): npm run test:staff
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
// Routes create an ImageKit client when loaded; uploads aren't used here.
process.env.IMAGEKIT_PRIVATE_KEY ||= 'test-key';
process.env.IMAGEKIT_PUBLIC_KEY ||= 'test-key';
process.env.IMAGEKIT_URL_ENDPOINT ||= 'https://ik.imagekit.io/test';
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
  const { adminIds } = require(path.join(SERVER, 'utils/accounts'));
  const { isAdmin, hasStaffRole } = require(path.join(SERVER, 'middleware/authMiddleware'));

  const admin = (await Admin.collection.insertOne({ name: 'Ada', email: 'ada@x.com', role: 'admin' })).insertedId;
  const mk = async (name, staffRoles = []) => (await User.collection.insertOne({ name, email: `${name.toLowerCase()}@x.com`, role: 'user', staffRoles, password: 'x', collegeName: 'AGEMC', yearOfStudy: '2nd Year' })).insertedId;
  const boss = await mk('Boss', ['admin']);
  const sam = await mk('Sam');
  const mia = await mk('Mia');
  const tok = (id) => jwt.sign({ id: String(id) }, 'test-secret');

  check('isAdmin: admin account', isAdmin({ role: 'admin' }));
  check('isAdmin: student with Admin role', isAdmin({ role: 'user', staffRoles: ['admin'] }));
  check('isAdmin: plain student is not', !isAdmin({ role: 'user', staffRoles: ['moderator'] }));
  check('staff admin has every staff tool', hasStaffRole({ role: 'user', staffRoles: ['admin'] }, 'aptitude-editor'));

  const app = express();
  app.use(express.json());
  app.use('/api/users', require(path.join(SERVER, 'routes/userRoutes')));
  const server = app.listen(0);
  const call = async (method, url, who, body) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok(who)}` },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  const roles = async (id) => (await User.findById(id).lean()).staffRoles;

  check('staff admin opens the admin users list', (await call('GET', '/users/admin/all', boss)).status === 200);
  check('plain student is refused', (await call('GET', '/users/admin/all', sam)).status === 403);

  let r = await call('PUT', `/users/admin/${sam}/staff-roles`, boss, { staffRoles: ['moderator'] });
  check('staff admin gives the moderator role', r.status === 200 && (await roles(sam)).join() === 'moderator', JSON.stringify(r.data));
  r = await call('PUT', `/users/admin/${sam}/staff-roles`, boss, { staffRoles: ['moderator', 'admin'] });
  check('staff admin cannot give the Admin role', r.status === 403 && (await roles(sam)).join() === 'moderator', r.data.message);
  r = await call('PUT', `/users/admin/${boss}/staff-roles`, boss, { staffRoles: ['admin', 'moderator'] });
  check('nobody changes their own roles', r.status === 403);

  r = await call('PUT', `/users/admin/${mia}/staff-roles`, admin, { staffRoles: ['admin'] });
  check('admin account gives the Admin role', r.status === 200 && (await roles(mia)).join() === 'admin');
  r = await call('PUT', `/users/admin/${mia}/staff-roles`, boss, { staffRoles: ['admin', 'news-editor'] });
  check('staff admin may add other roles to a staff admin', r.status === 200 && (await roles(mia)).join() === 'admin,news-editor');
  r = await call('PUT', `/users/admin/${mia}/staff-roles`, boss, { staffRoles: ['news-editor'] });
  check('staff admin cannot remove the Admin role', r.status === 403 && (await roles(mia)).includes('admin'));

  const ids = (await adminIds()).map(String);
  check('admin alerts reach staff admins too', ids.includes(String(admin)) && ids.includes(String(boss)) && ids.includes(String(mia)) && !ids.includes(String(sam)));

  r = await call('PUT', `/users/admin/${boss}/staff-roles`, admin, { staffRoles: [] });
  check('admin account removes the Admin role', r.status === 200);
  check('access ends on the next request', (await call('GET', '/users/admin/all', boss)).status === 403);

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
