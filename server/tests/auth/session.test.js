// How long a sign-in lasts: a day on the website, 90 renewing days in the app,
// and none of them survive a password change.
// Usage (from server/): npm run test:auth
process.env.JWT_SECRET = 'test-secret';
process.env.OTP_HASH_SECRET ||= 'test-otp';
process.env.IMAGEKIT_PRIVATE_KEY ||= 'test-key';
process.env.IMAGEKIT_PUBLIC_KEY ||= 'test-key';
process.env.IMAGEKIT_URL_ENDPOINT ||= 'https://ik.imagekit.io/test';
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || extra === '' ? '' : `  (${extra})`}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = 86400;

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = require('../../models/User');
  const id = String((await User.collection.insertOne({
    name: 'Asha', username: 'asha', email: 'asha@x.com', role: 'user', password: await bcrypt.hash('first-password', 4),
    collegeName: 'AGEMC', yearOfStudy: '2nd Year',
  })).insertedId);

  const app = express();
  app.use(express.json());
  app.use('/auth', require('../../routes/authRoutes'));
  app.use('/users', require('../../routes/userRoutes'));
  const server = app.listen(0);
  const call = async (method, url, { token, body } = {}) => {
    const res = await fetch(`http://localhost:${server.address().port}${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const login = (password, extra) => call('POST', '/auth/login', { body: { email: 'asha@x.com', password, ...extra } });
  const days = (token) => { const t = jwt.decode(token); return (t.exp - t.iat) / DAY; };
  // A token made some time ago.
  const aged = (daysAgo, claims) => {
    const iat = Math.floor(Date.now() / 1000) - daysAgo * DAY;
    return jwt.sign({ id, iat, exp: iat + (claims.app ? 90 : 1) * DAY, ...claims }, 'test-secret');
  };

  const web = await login('first-password');
  const phone = await login('first-password', { app: true });
  check('the website signs in for 1 day', days(web.json.token) === 1, JSON.stringify(web.json));
  check('the app signs in for 90 days', days(phone.json.token) === 90);
  check('app must be exactly true', days((await login('first-password', { app: 'yes' })).json.token) === 1);

  check('a new app sign-in is not renewed yet', !(await call('GET', '/auth/me', { token: phone.json.token })).json.token);
  const renewed = (await call('GET', '/auth/me', { token: aged(60, { app: true }) })).json.token;
  check('an older app sign-in is renewed for 90 more days', renewed && days(renewed) === 90 && jwt.decode(renewed).app === true);
  check('a website sign-in is never renewed', !(await call('GET', '/auth/me', { token: aged(0.9, {}) })).json.token);
  check('an app unused for over 90 days must sign in', (await call('GET', '/auth/me', { token: aged(91, { app: true }) })).status === 401);

  await wait(1100); // token times are whole seconds
  const changed = await call('PUT', '/users/me/password', { token: phone.json.token, body: { currentPassword: 'first-password', newPassword: 'second-password', confirmNewPassword: 'second-password' } });
  check('changing the password keeps this phone signed in', changed.status === 200 && days(changed.json.token) === 90 && (await call('GET', '/auth/me', { token: changed.json.token })).status === 200, JSON.stringify(changed));
  const old = await call('GET', '/auth/me', { token: phone.json.token });
  check('and signs out older sign-ins', old.status === 401 && /invalid or expired/i.test(old.json.message), JSON.stringify(old));
  check('including the website', (await call('GET', '/auth/me', { token: web.json.token })).status === 401);
  check('the new password works', (await login('second-password')).status === 200);
  check('the old password does not', (await login('first-password')).status === 401);

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
