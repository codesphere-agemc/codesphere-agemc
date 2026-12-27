// Daily app reminders: who gets them, when, what they say, once a day, and the
// off switches. Usage (from server/): npm run test:practice
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
delete process.env.RENDER;
delete process.env.NODE_ENV;
delete process.env.DAILY_PRACTICE_NOTIFICATIONS;
const load = (p) => require(path.join(SERVER, p));
const req = (m) => load(`node_modules/${m}`);
const { MongoMemoryServer } = req('mongodb-memory-server');
const mongoose = req('mongoose');
const express = req('express');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = load('models/User');
  const Notification = load('models/Notification');
  const DebugProgress = load('models/DebugProgress');
  const { AptitudeQuestion, AptitudeDailyAttempt, AptitudeProgress } = load('models/Aptitude');
  const { dateInIndia, shiftDate } = load('utils/progress');
  const { createToken } = load('utils/tokens');
  const { tick } = load('utils/practiceReminders');
  const today = dateInIndia();
  const at = (time, day = today) => new Date(`${day}T${time}:00+05:30`);
  const daysAgo = (n) => new Date(Date.now() - n * 86400000);
  const mk = async (name, extra = {}) => (await User.collection.insertOne({ name, email: `${name}@private.test`, role: 'user', ...extra })).insertedId;

  // ---------- who uses the app ----------
  const app = express();
  app.use('/notifications', load('routes/notificationRoutes'));
  const server = app.listen(0);
  const get = (id, options) => fetch(`http://localhost:${server.address().port}/notifications`, { headers: { Authorization: `Bearer ${createToken({ _id: id }, options)}` } });
  const asha = await mk('asha');
  const web = await mk('web');
  await Promise.all([get(asha, { app: true }), get(web)]);
  await wait(300);
  const seen = async (id) => (await User.findById(id).lean()).appSeenAt;
  const first = await seen(asha);
  check('the app is noticed, the website is not', Boolean(first) && !(await seen(web)));
  await get(asha, { app: true });
  await wait(200);
  check('and saved at most every 12 hours', (await seen(asha)).getTime() === first.getTime());

  const recent = { appSeenAt: daysAgo(1) };
  const done = await mk('done', recent);
  const muted = await mk('muted', { ...recent, mutedNotifications: ['bug-daily'] });
  const fresh = await mk('fresh', recent);
  await mk('removed', { appSeenAt: daysAgo(20) });
  await AptitudeQuestion.collection.insertMany(Array.from({ length: 12 }, (_, i) => ({ code: `q${i}`, status: 'published', category: ['quantitative', 'logical', 'verbal', 'data-interpretation'][i % 4], statement: 'SECRET QUESTION' })));
  await DebugProgress.collection.insertMany([
    { user: asha, streak: 5, lastCompletedDate: shiftDate(today, -1), completed: [] },
    { user: done, streak: 3, lastCompletedDate: today, completed: [] },
  ]);
  await AptitudeDailyAttempt.collection.insertOne({ user: done, day: today, submittedAt: new Date(), answers: [] });
  const [known, gone] = await AptitudeQuestion.find().select('_id').limit(2).lean();
  await AptitudeQuestion.collection.updateOne({ _id: gone._id }, { $set: { status: 'archived' } });
  await AptitudeProgress.collection.insertOne({ user: asha, streak: 2, lastCompletedDate: shiftDate(today, -1), completed: [], mistakes: [known, gone].map((q) => ({ question: q._id, at: daysAgo(5) })) });

  // ---------- when ----------
  const all = (type) => Notification.find({ type }).lean();
  const count = () => Notification.countDocuments();
  await tick(at('10:00'));
  check('a local copy never sends', await count() === 0);
  process.env.DAILY_PRACTICE_NOTIFICATIONS = 'on';
  await tick(at('08:59'));
  await tick(at('22:00'));
  check('nothing before 9 AM or late at night', await count() === 0);
  await Promise.all([tick(at('09:01')), tick(at('09:01'))]);
  const aptitude = await all('aptitude-daily');
  const names = (rows) => rows.map((r) => String(r.user)).sort().join();
  const ids = (...list) => list.map(String).sort().join();
  check('9 AM: aptitude only, once, to app members who have not done it', await count() === 3 && names(aptitude) === ids(asha, muted, fresh), await count());
  await Promise.all([tick(at('18:01')), tick(at('18:01'))]);
  const bugs = await all('bug-daily');
  check('6 PM: the bug, once, not to those who did it or turned it off', await count() === 5 && names(bugs) === ids(asha, fresh), await count());
  await tick(at('20:00'));
  check('not again the same day', await count() === 5);

  // ---------- what ----------
  const of = (rows, id) => rows.find((r) => String(r.user) === String(id));
  check('each opens its page', aptitude.every((n) => n.link === '/aptitude/daily') && bugs.every((n) => n.link === '/playground#debugging-arena'));
  check('the bug reminder has the streak', of(bugs, asha).title === 'Keep your 5-day streak going' && of(bugs, fresh).title === 'Today’s bug is waiting for you');
  check('so does the aptitude one', /^Keep your 2-day streak going\. \d+ questions in \d+ minutes?\. Earn up to \d+ XP\. Then revise 1 you got wrong before\.$/.test(of(aptitude, asha).body) && /^\d+ questions.*XP\.$/.test(of(aptitude, fresh).body), of(aptitude, asha).body);
  check('no question text', !JSON.stringify(aptitude).includes('SECRET QUESTION'));

  const jobs = await load('utils/insights').jobInsights();
  check('the Analytics page shows both runs', jobs.find((j) => j.id === 'aptitude-daily').sent === 3 && jobs.find((j) => j.id === 'bug-daily').sent === 2);
  await tick(at('09:05', shiftDate(today, 1)));
  check('again the next day', (await all('aptitude-daily')).length === 7);
  process.env.DAILY_PRACTICE_NOTIFICATIONS = 'off';
  await tick(at('09:05', shiftDate(today, 2)));
  check('off means off', (await all('aptitude-daily')).length === 7);

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
