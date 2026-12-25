// Daily practice email: who gets it, what it says, the email limit, once a day,
// and the off switch. Usage (from server/): npm run test:practice
const fs = require('fs');
const path = require('path');
const http = require('http');
const SERVER = path.resolve(__dirname, '../..');
Object.assign(process.env, { JWT_SECRET: 'test-secret', BREVO_API_KEY: 'k', BREVO_SENDER_EMAIL: 'club@x.test', EMAIL_RESERVE: '50', CLIENT_URL: 'https://site.test', API_PUBLIC_URL: 'https://api.test/api', DAILY_PRACTICE_HOUR: '8' });
delete process.env.RENDER;
delete process.env.NODE_ENV;
delete process.env.DAILY_PRACTICE_EMAIL;
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const { MongoMemoryServer } = req('mongodb-memory-server');
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };

(async () => {
  const brevo = { credits: 300, requests: [] };
  const fake = http.createServer((q, s) => {
    let body = '';
    q.on('data', (d) => { body += d; }).on('end', () => {
      s.setHeader('Content-Type', 'application/json');
      if (q.url.endsWith('/account')) return s.end(JSON.stringify({ plan: [{ type: 'free', credits: brevo.credits }] }));
      brevo.requests.push(JSON.parse(body));
      s.statusCode = 201;
      return s.end('{}');
    });
  }).listen(0);
  process.env.BREVO_API_URL = `http://localhost:${fake.address().port}/v3/smtp/email`;

  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const load = (p) => require(path.join(SERVER, p));
  const User = load('models/User');
  const DebugProgress = load('models/DebugProgress');
  const JobRun = load('models/JobRun');
  const { GuidedProject, GuidedProgress } = load('models/Project');
  const { ReverseChallenge, ReverseAttempt } = load('models/Reverse');
  const { AptitudeQuestion, AptitudeDailyAttempt } = load('models/Aptitude');
  const { dateInIndia, shiftDate } = load('utils/progress');
  const practice = load('utils/dailyPractice');
  const today = dateInIndia();
  const at = (time, day = today) => new Date(`${day}T${time}:00+05:30`);
  const daysAgo = (n) => new Date(Date.now() - n * 86400000);
  const oid = () => new mongoose.Types.ObjectId();

  const mk = async (name, joined, extra = {}) => (await User.collection.insertOne({ name, email: `${name.split(' ')[0].toLowerCase()}@private.test`, role: 'user', createdAt: joined, ...extra })).insertedId;
  const asha = await mk('Asha <b>Roy</b>', daysAgo(200));
  const bela = await mk('Bela', daysAgo(2));
  const chand = await mk('Chand', daysAgo(200));
  await mk('Gone', daysAgo(200));
  await mk('Off', daysAgo(1), { practiceEmailsOptOut: true });
  await mk('Boss', daysAgo(1), { role: 'admin' });

  await AptitudeQuestion.collection.insertMany(Array.from({ length: 8 }, (_, i) => ({ code: `q${i}`, status: 'published', category: ['quantitative', 'logical', 'verbal', 'data-interpretation'][i % 4], statement: 'SECRET QUESTION' })));
  const guided = (slug, title) => ({ _id: oid(), slug, title, summary: `About ${title}.`, status: 'published', milestones: [{ title: 'm', tasks: ['Set up', 'Draw the map'] }] });
  const elephant = guided('elephant', 'Elephant Alert');
  const river = guided('river', 'River Watch');
  await GuidedProject.collection.insertMany([river, elephant]);
  const problems = ['one', 'two', 'three'].map((slug) => ({ _id: oid(), slug, title: `Problem ${slug}`, status: 'published', level: 'Beginner', topic: 'Loops', points: 20, estMinutes: 10 }));
  await ReverseChallenge.collection.insertMany([...problems, { _id: oid(), slug: 'hidden', title: 'Draft', status: 'draft', level: 'Beginner', topic: 'x', points: 5 }]);

  await DebugProgress.collection.insertOne({ user: asha, streak: 5, lastCompletedDate: shiftDate(today, -1), completed: [], updatedAt: daysAgo(1) });
  await DebugProgress.collection.insertOne({ user: chand, streak: 3, lastCompletedDate: today, completed: [], updatedAt: new Date() });
  await GuidedProgress.collection.insertOne({ user: asha, guided: elephant._id, done: ['0:0'], updatedAt: daysAgo(3) });
  await ReverseAttempt.collection.insertMany(['one', 'three'].map((slug) => ({ user: asha, challenge: problems.find((p) => p.slug === slug)._id, kind: 'submit', verdict: 'accepted', updatedAt: daysAgo(40) })));
  await AptitudeDailyAttempt.collection.insertOne({ user: chand, day: today, submittedAt: new Date(), answers: [], updatedAt: new Date() });

  // ---------- when ----------
  check('a local copy never sends', await practice.tick(at('09:00')) === null && !brevo.requests.length);
  process.env.DAILY_PRACTICE_EMAIL = 'on';
  check('nothing before the hour or late at night', await practice.tick(at('07:59')) === null && await practice.tick(at('22:30')) === null && !brevo.requests.length);
  const both = await Promise.all([practice.tick(at('08:01')), practice.tick(at('08:01'))]);
  check('two servers at once send it only once', both.filter(Boolean).length === 1 && brevo.requests.length === 1);
  check('not again the same day', await practice.tick(at('15:00')) === null && brevo.requests.length === 1);

  // ---------- who ----------
  const mails = brevo.requests[0].messageVersions;
  const to = (name) => mails.find((m) => m.to[0].email === `${name}@private.test`);
  check('active and new members only: not inactive, turned off or admin', mails.length === 3 && to('asha') && to('bela') && to('chand'), mails.map((m) => m.to[0].email).join(' '));
  check('each email is to one person', mails.every((m) => m.to.length === 1));

  // ---------- what ----------
  const a = to('asha');
  const b = to('bela');
  const c = to('chand');
  check('all four parts, each with its link', ['/aptitude/daily', '/playground#debugging-arena', '/projects/guided/', '/reverse-coding/'].every((p) => mails.every((m) => m.htmlContent.includes(`https://site.test${p}`) && m.textContent.includes(`https://site.test${p}`))));
  check('the streak at risk is in the subject', a.subject === 'Asha, keep your 5-day streak going' && b.subject === 'Bela, your practice for today', `${a.subject} | ${b.subject}`);
  check('own project with progress and next step', /Elephant Alert\n50% done\. Next: Draw the map/.test(a.textContent));
  check('no project yet: the busiest one is suggested', /Start a project: Elephant Alert/.test(b.textContent) && /1 student is building it now/.test(b.textContent));
  check('a solved problem is not sent again', a.textContent.includes('/reverse-coding/two') && !mails.some((m) => m.textContent.includes('Draft')));
  check('finished parts say so', (c.textContent.match(/Done for today/g) || []).length === 2 && c.subject === 'Chand, your practice for today');
  check('no question text or raw HTML from names', !JSON.stringify(mails).includes('SECRET QUESTION') && !a.htmlContent.includes('<b>Roy'));
  const day2 = practice.practiceEmail({ _id: bela, name: 'Bela', email: 'x' }, await practice.loadPractice([{ _id: bela }], shiftDate(today, 1)));
  check('a different problem the next day', /reverse-coding\/(\w+)/.exec(day2.textContent)[1] !== /reverse-coding\/(\w+)/.exec(b.textContent)[1]);

  // ---------- limit ----------
  brevo.credits = 52;
  await JobRun.updateOne({ _id: 'daily-practice' }, { $set: { lastDate: 'x' } });
  let out = await practice.tick(at('09:00'));
  check('near the limit, the most recently active come first', out.sent === 2 && out.skipped === 1 && brevo.requests[1].messageVersions[0].to[0].email === 'chand@private.test', JSON.stringify(out));
  brevo.credits = 50;
  await JobRun.updateOne({ _id: 'daily-practice' }, { $set: { lastDate: 'x' } });
  out = await practice.tick(at('09:00'));
  check('the emails kept for sign-up codes are never used', out.sent === 0 && out.skipped === 3 && brevo.requests.length === 2, JSON.stringify(out));
  const job = (await load('utils/insights').jobInsights()).find((j) => j.id === 'daily-practice');
  check('the Analytics page shows the run', job.on && job.sent === 0 && job.skipped === 3);

  // ---------- switches ----------
  const app = express();
  app.use(express.json());
  app.use('/newsletter', load('routes/newsletterRoutes'));
  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}/newsletter`;
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ id: String(bela) }, 'test-secret')}` };
  check('on by default in preferences', (await (await fetch(`${base}/me`, { headers })).json()).practice === true);
  const off = await (await fetch(`${base}/me`, { method: 'PUT', headers, body: '{"practice":false}' })).json();
  check('can be turned off without touching other emails', off.practice === false && off.updates === true && off.race === true);
  const link = /https:\/\/api\.test\/api\/newsletter(\/unsubscribe\S+)/.exec(a.textContent)[1];
  const unsub = await fetch(base + link);
  const after = await User.findById(asha).lean();
  check('the link in the email stops only this email', unsub.status === 200 && after.practiceEmailsOptOut === true && !after.updateEmailsOptOut);
  check('and they are left out next time', (await practice.membersDue(today)).map((u) => u.name).join() === 'Chand');

  // ---------- every day or every third day ----------
  const quiet = [];
  for (let i = 0; i < 15; i += 1) {
    const _id = new mongoose.Types.ObjectId(`${'a'.repeat(23)}${i.toString(16)}`);
    quiet.push(`Quiet${i}`);
    await User.collection.insertOne({ _id, name: `Quiet${i}`, email: `quiet${i}@private.test`, role: 'user', createdAt: daysAgo(15) });
  }
  const turns = [];
  for (let n = 0; n < 6; n += 1) turns.push((await practice.membersDue(shiftDate(today, n))).map((u) => u.name));
  check('active in the last week: every day', turns.every((t) => t.includes('Chand')));
  check('everyone else: every third day, a third each day', quiet.every((name) => {
    const got = turns.map((t) => t.includes(name));
    return got.slice(0, 3).filter(Boolean).length === 1 && [0, 1, 2].every((n) => got[n] === got[n + 3]);
  }) && turns.every((t) => t.filter((name) => name.startsWith('Quiet')).length === 5));
  check('back to every day once they return', await (async () => {
    const away = quiet.find((name) => !turns[0].includes(name));
    const { _id } = await User.findOne({ name: away }).lean();
    await DebugProgress.collection.insertOne({ user: _id, streak: 1, completed: [], updatedAt: new Date() });
    return (await practice.membersDue(today)).some((u) => u.name === away) && (await practice.membersDue(shiftDate(today, 1))).some((u) => u.name === away);
  })());

  if (process.env.PREVIEW) fs.writeFileSync(process.env.PREVIEW, a.htmlContent.replace(/https:\/\/site\.test\/email-logo\.png/, 'https://codesphereagemc.vercel.app/email-logo.png'));
  server.close();
  fake.close();
  await mongoose.disconnect();
  await mongo.stop();
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
