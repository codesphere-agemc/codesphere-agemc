// Admin analytics: who counts as active, email quota and reserve, server
// measurements, and who may see any of it. Usage (from server/): npm run test:insights
const path = require('path');
const http = require('http');
const SERVER = path.resolve(__dirname, '../..');
Object.assign(process.env, { JWT_SECRET: 'test-secret', INSIGHTS_TRACK: 'on', BREVO_API_KEY: 'k', BREVO_SENDER_EMAIL: 'club@x.test', CONTACT_RECEIVER_EMAIL: 'club@x.test', EMAIL_RESERVE: '50', BREVO_DAILY_LIMIT: '300' });
delete process.env.RENDER;
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const { MongoMemoryServer } = req('mongodb-memory-server');
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };

(async () => {
  // A stand-in for Brevo.
  const brevo = { credits: 300, sent: [], down: false, refuse: false };
  const fake = http.createServer((q, s) => {
    let body = '';
    q.on('data', (d) => { body += d; }).on('end', () => {
      s.setHeader('Content-Type', 'application/json');
      if (q.url.endsWith('/account')) {
        s.statusCode = brevo.down ? 500 : 200;
        return s.end(JSON.stringify({ plan: [{ type: 'free', credits: brevo.credits, creditsType: 'sendLimit' }, { type: 'sms', credits: 9999 }] }));
      }
      if (brevo.refuse) { s.statusCode = 400; return s.end('{"message":"bad address someone@private.test"}'); }
      const mail = JSON.parse(body);
      const n = mail.messageVersions?.length || 1;
      brevo.credits -= n;
      brevo.sent.push(n);
      s.statusCode = 201;
      return s.end('{}');
    });
  }).listen(0);
  process.env.BREVO_API_URL = `http://localhost:${fake.address().port}/v3/smtp/email`;

  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const load = (p) => require(path.join(SERVER, p));
  const User = load('models/User');
  const Admin = load('models/Admin');
  const { DailyActivity, DailyVisitor, DailyStat, EmailEvent } = load('models/Insight');
  await Promise.all([DailyActivity.init(), DailyStat.init()]);
  const traffic = load('utils/traffic');
  const { judge } = load('utils/insights');
  const { emailQuota } = load('utils/mailer');
  const { broadcastUpdate } = load('utils/broadcast');
  const { dateInIndia, shiftDate } = load('utils/progress');

  const users = [];
  for (const name of ['Asha', 'Bela', 'Chand']) {
    const u = await User.collection.insertOne({ name, email: `${name.toLowerCase()}@private.test`, username: name.toLowerCase(), role: 'user', yearOfStudy: '2nd Year', createdAt: new Date(Date.now() - 5 * 86400000) });
    users.push({ id: u.insertedId, token: jwt.sign({ id: String(u.insertedId) }, 'test-secret') });
  }
  const a = await Admin.collection.insertOne({ name: 'Boss', email: 'boss@private.test', role: 'admin' });
  const admin = jwt.sign({ id: String(a.insertedId) }, 'test-secret');

  const app = express();
  app.use(express.json());
  app.use(traffic.measureRequests);
  app.use('/api/insights', load('routes/insightsRoutes'));
  app.use('/api/contact', load('routes/contactRoutes'));
  app.get('/api/things/:id', (q, s) => s.json({}));
  app.get('/api/broken', (q, s) => s.status(500).json({}));
  const server = app.listen(0);
  const call = async (method, url, { token, body, headers = {} } = {}) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  const visit = (p, token, headers = {}, extra = {}) => call('POST', '/insights/visit', { token, body: { path: p, ...extra }, headers: { Origin: 'http://localhost:5173', ...headers } });
  const today = dateInIndia();

  // ---------- access ----------
  for (const url of ['/insights', '/insights/summary', `/insights/members?day=${today}`]) {
    const [guest, member] = await Promise.all([call('GET', url), call('GET', url, { token: users[0].token })]);
    check(`${url} is for admins only`, guest.status === 401 && member.status === 403);
  }

  // ---------- visits ----------
  await visit('/forum/123', users[0].token);
  await visit('/projects', users[0].token);
  await visit('/projects', users[0].token, {}, { ping: true });
  await visit('/', users[1].token);
  await visit('/', admin);
  await visit('/', undefined, { 'X-Forwarded-For': '1.1.1.1', 'User-Agent': 'A' });
  await visit('/', undefined, { 'X-Forwarded-For': '1.1.1.1', 'User-Agent': 'A' });
  await visit('/', undefined, { 'X-Forwarded-For': '2.2.2.2', 'User-Agent': 'A' });
  await call('POST', '/insights/visit', { body: { path: '/' } }); // a script: no Origin
  let r = await call('GET', '/insights?days=7', { token: admin });
  let m = r.data.members;
  check('each member counts once, admins not at all', m.today === 2 && m.week === 2, JSON.stringify([m.today, m.week]));
  check('visitors count once, scripts not at all', m.visitorsToday === 2, m.visitorsToday);
  check('online now', r.data.online.members === 2 && r.data.online.visitors === 2);
  check('a ping is not a page view', m.sections.find((s) => s.id === 'projects').views === 1 && m.hours.reduce((x, y) => x + y, 0) === 6, JSON.stringify(m.sections));
  await visit('/news', users[0].token);
  r = await call('GET', '/insights?days=7', { token: admin });
  check('coming back later the same day adds nobody', r.data.members.today === 2);
  r = await call('GET', `/insights/members?day=${today}`, { token: admin });
  const asha = r.data.items.find((i) => i.name === 'Asha');
  check('names for a day, with the sections they used', r.data.items.length === 2 && ['forum', 'projects', 'news'].every((s) => asha.sections.includes(s)) && !JSON.stringify(r.data).includes('private.test'));
  check('no address or browser is stored for visitors', !/1\.1\.1\.1|2\.2\.2\.2/.test(JSON.stringify(await DailyVisitor.find().lean())));
  check('old names are set to be deleted', Math.round(((await DailyActivity.findOne().lean()).expiresAt - Date.now()) / 86400000) === 90);

  // ---------- history ----------
  await DailyActivity.collection.insertOne({ day: shiftDate(today, -20), user: users[2].id, firstAt: new Date(Date.now() - 20 * 86400000), lastAt: new Date(Date.now() - 20 * 86400000), views: 1, sections: [] });
  r = await call('GET', '/insights/members?away=1', { token: admin });
  check('members who stopped coming', r.data.items.length === 1 && r.data.items[0].name === 'Chand');
  r = await call('GET', '/insights?days=7', { token: admin });
  m = r.data.members;
  const joinDay = m.days.find((d) => d.day === shiftDate(today, -5));
  check('days before counting are marked as estimates', joinDay.estimated && joinDay.members === 3 && joinDay.signups === 3 && !m.days[6].estimated, JSON.stringify(joinDay));
  check('no comparison without earlier data', m.yesterday === null && m.lastWeek === null);

  // ---------- emails ----------
  const news = { title: 'Big news', body: 'x', link: '/events/x', type: 'event', sendNotification: false };
  let out = await broadcastUpdate(news);
  check('an announcement goes out when there is room', out.emails.sent === 3 && brevo.sent.length === 1);
  check('the quota follows straight away', (await emailQuota()).left === 297);
  brevo.credits = 52;
  out = await broadcastUpdate(news);
  check('an announcement that needs the reserve is stopped, with the reason', out.emails.blocked && out.emails.sent === 0 && brevo.sent.length === 1 && /needs 3 emails, but only 2/.test(out.emails.message), out.emails.message);
  brevo.credits = 56;
  const both = await Promise.all([broadcastUpdate(news), broadcastUpdate(news), broadcastUpdate(news)]);
  check('announcements sent together cannot both use the last emails', both.filter((b) => b.emails.sent === 3).length === 2 && both.filter((b) => b.emails.blocked).length === 1 && brevo.credits === 50);
  const contact = { name: 'Guest', email: 'guest@private.test', subject: 'Hello there', message: 'A message that is long enough to send.' };
  r = await call('POST', '/contact', { body: contact });
  check('single emails still go out from the reserve', r.status === 200 && brevo.credits === 49, r.data.message);
  brevo.refuse = true;
  r = await call('POST', '/contact', { body: contact });
  check('a refused email is reported', r.status === 502);
  await new Promise((done) => { setTimeout(done, 200); });
  const failure = await EmailEvent.findOne({ status: 'failed' }).lean();
  check('the log never holds an address', failure && !JSON.stringify(await EmailEvent.find().lean()).includes('private.test'), failure?.reason);
  r = await call('GET', '/insights?days=7', { token: admin });
  const kinds = Object.fromEntries(r.data.emails.today.map((k) => [k.kind, k]));
  check('emails are counted by type and result', kinds.announcements.sent === 9 && kinds.announcements.stopped === 6 && kinds.contact.sent === 1 && kinds.contact.failed === 1, JSON.stringify(kinds));
  brevo.down = true;
  const guess = await emailQuota({ fresh: true });
  check('falls back to our own count when Brevo is down', guess.source === 'estimate' && guess.left === 290, JSON.stringify(guess));

  // ---------- server ----------
  await Promise.all([1, 2, 3].map((n) => call('GET', `/things/${n}`)));
  await call('GET', '/broken');
  r = await call('GET', '/insights', { token: admin });
  const s = r.data.server;
  check('requests are grouped by route, without ids', s.slowRoutes.some((x) => x.route === 'GET /things/:id' && x.count === 3), JSON.stringify(s.slowRoutes));
  check('failed requests are counted, analytics requests are not', s.errors === 2 && s.requestsLastHour === 6, `${s.errors} of ${s.requestsLastHour}`);
  check('database health is reported', s.database.ok && s.database.sizeMb !== null);
  const calm = { requestsLastHour: 100, p95Ms: 200, errorPercent: 0, memoryPercent: 40, cpuPercent: 5, delayMs: 20 };
  const db = { ok: true, percent: 10 };
  check('status: healthy, busy, needs attention', judge(calm, db).level === 'good' && judge({ ...calm, memoryPercent: 85 }, db).level === 'warning' && judge(calm, { ok: false, percent: null }).level === 'critical');
  check('a handful of slow requests does not raise an alarm', judge({ ...calm, requestsLastHour: 5, p95Ms: 9000, errorPercent: 40 }, db).level === 'good');

  process.env.INSIGHTS_TRACK = 'off';
  await visit('/', users[2].token);
  await traffic.flush();
  check('a local copy records nothing', (await DailyStat.findById(today).lean()).members === 2);

  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
  server.close();
  fake.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
