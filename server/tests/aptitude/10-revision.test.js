// Smart revision: when a wrong answer comes back, the daily limit, and what
// starts it again. Usage (from server/): npm run test:aptitude
const path = require('path');
process.env.JWT_SECRET = 'test-secret';
const SERVER = path.resolve(__dirname, '../..');
const load = (p) => require(path.join(SERVER, p));
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || extra === '' ? '' : `  (${JSON.stringify(extra)})`}`); };

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const { AptitudeQuestion, AptitudeAttempt, AptitudeProgress } = load('models/Aptitude');
  await Promise.all([AptitudeAttempt.syncIndexes(), AptitudeProgress.syncIndexes()]);
  const { dateInIndia, shiftDate } = load('utils/progress');
  const { addMistakes, saveRevision, countsFor } = load('utils/revision');
  const today = dateInIndia();
  const daysAgo = (n) => new Date(Date.now() - n * 86400000);
  await AptitudeQuestion.insertMany(load('data/aptitudeQuestions').prepared().slice(0, 30).map(({ verify, ...q }) => ({ ...q, status: 'published' })));
  const qs = await AptitudeQuestion.find().sort({ code: 1 }).lean();
  const mk = async (name) => {
    const _id = (await load('models/User').collection.insertOne({ name, email: `${name}@x.com`, role: 'user' })).insertedId;
    return { _id, token: jwt.sign({ id: String(_id) }, 'test-secret') };
  };
  const [asha, dev, old] = [await mk('asha'), await mk('dev'), await mk('old')];
  const app = express();
  app.use(express.json());
  app.use('/', load('routes/aptitudeProgressRoutes'));
  app.use('/', load('routes/aptitudeRoutes'));
  const server = app.listen(0);
  const call = async (method, url, body, who = asha) => {
    const res = await fetch(`http://localhost:${server.address().port}${url}`, { method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${who.token}` } : {}) }, body: body && JSON.stringify(body) });
    return { status: res.status, ...(await res.json()) };
  };
  const entry = async (q, who = asha) => (await AptitudeProgress.findOne({ user: who._id }).lean()).mistakes.find((m) => String(m.question) === String(q._id));
  const set = (q, change, who = asha) => AptitudeProgress.updateOne({ user: who._id, 'mistakes.question': q._id }, { $set: Object.fromEntries(Object.entries(change).map(([k, v]) => [`mistakes.$.${k}`, v])) });
  const wrong = (q) => (q.answer + 1) % q.options.length;
  const [a, b, c] = qs;

  // ---------- a mistake comes back tomorrow ----------
  check('needs sign-in', (await call('GET', '/revise', null, null)).status === 401 && (await call('POST', `/revise/${a._id}`, { selected: 0 }, null)).status === 401);
  let r = await call('GET', '/revise');
  check('nothing at first', r.status === 200 && !r.questions.length && r.next === '' && r.eachDay === 10, r);
  await call('POST', `/questions/${a._id}/answer`, { selected: wrong(a) });
  r = await call('GET', '/revise');
  check('not the same day', !r.questions.length && r.next === shiftDate(today, 1), r);
  check('and can’t be answered early', (await call('POST', `/revise/${a._id}`, { selected: a.answer })).status === 409);

  // ---------- right three times ----------
  await set(a, { due: today });
  r = await call('GET', '/revise');
  check('there when due, without the answer', r.questions.length === 1 && r.questions[0].step === 0 && !('answer' in r.questions[0]) && !('explanation' in r.questions[0]), r.questions[0]);
  check('counted on the Aptitude page and in the notebook', (await call('GET', '/mistakes')).toRevise === 1 && (await countsFor([await AptitudeProgress.findOne({ user: asha._id }).lean()])).get(String(asha._id)) === 1);
  check('a bad option is refused', (await call('POST', `/revise/${a._id}`, { selected: 9 })).status === 400 && (await call('POST', `/revise/${a._id}`, {})).status === 400 && (await call('POST', '/revise/nope', { selected: 1 })).status === 404);
  const twice = await Promise.all([1, 2].map(() => call('POST', `/revise/${a._id}`, { selected: a.answer, seconds: 12 })));
  r = twice.find((x) => x.status === 200);
  check('a double tap counts once', twice.map((x) => x.status).sort().join() === '200,409', twice.map((x) => x.status));
  check('right: back in 3 days, with the solution', r.correct && r.revision.due === shiftDate(today, 3) && r.revision.step === 1 && r.explanation === a.explanation, r.revision);
  check('it counts as practice today', r.streak === 1 && r.answeredToday === 2, r);
  check('without XP, because the solution was already shown', r.xp === 0 && r.seen === true, r);
  check('step by step to understood', await (async () => {
    const second = await saveRevision(asha._id, a._id, true, shiftDate(today, 3));
    const early = await saveRevision(asha._id, a._id, true, shiftDate(today, 9));
    const third = await saveRevision(asha._id, a._id, true, shiftDate(today, 10));
    return second.due === shiftDate(today, 10) && early === null && third.understood && third.due === '' && (await entry(a)).understood;
  })());

  // ---------- wrong starts again ----------
  await call('POST', `/questions/${b._id}/answer`, { selected: wrong(b) });
  await set(b, { due: today, step: 2 });
  r = await call('POST', `/revise/${b._id}`, { selected: null });
  check('"I don’t know" shows the answer and starts again', r.status === 200 && !r.correct && r.answer === b.answer && r.revision.step === 0 && r.revision.due === shiftDate(today, 1), r);
  await call('POST', `/questions/${a._id}/answer`, { selected: wrong(a) });
  check('wrong again elsewhere: an understood one returns, once', await (async () => {
    const m = await entry(a);
    const { mistakes } = await AptitudeProgress.findOne({ user: asha._id }).lean();
    return !m.understood && m.step === 0 && m.due === shiftDate(today, 1) && mistakes.length === 2;
  })());
  await call('POST', `/mistakes/${a._id}`, { understood: true });
  await set(a, { due: today, revised: '' });
  check('"Got it" stops it', !(await call('GET', '/revise')).questions.length);
  await call('POST', `/mistakes/${a._id}`, { understood: false });
  check('"Review again" brings it back today', (await call('GET', '/revise')).questions.length === 1);

  // ---------- the daily limit ----------
  await Promise.all([addMistakes(dev._id, qs.slice(0, 15).map((q) => q._id), daysAgo(4)), addMistakes(dev._id, qs.slice(0, 15).map((q) => q._id), daysAgo(4))]);
  check('added at the same time: no doubles', (await AptitudeProgress.findOne({ user: dev._id }).lean()).mistakes.length === 15);
  await set(c, { due: shiftDate(today, -9) }, dev);
  await AptitudeQuestion.updateOne({ _id: qs[1]._id }, { status: 'archived' });
  r = await call('GET', '/revise', null, dev);
  check('10 a day, longest waiting first, not removed questions', r.questions.length === 10 && r.ready === 14 && r.questions[0].id === String(c._id) && !r.questions.some((q) => q.id === String(qs[1]._id)), [r.questions.length, r.ready]);
  for (const q of r.questions) await call('POST', `/revise/${q.id}`, { selected: null }, dev);
  const left = qs.slice(0, 15).find((q) => q !== qs[1] && !r.questions.some((x) => x.id === String(q._id)));
  r = await call('GET', '/revise', null, dev);
  check('then no more until tomorrow', !r.questions.length && r.ready === 4 && r.doneToday === 10 && (await call('POST', `/revise/${left._id}`, { selected: 0 }, dev)).status === 409, r);

  // ---------- notebooks from before this ----------
  await AptitudeProgress.collection.insertOne({ user: old._id, mistakes: [{ question: a._id, at: daysAgo(30), understood: false }, { question: c._id, at: daysAgo(30), understood: true }, { question: qs[3]._id, at: new Date(), understood: false }] });
  r = await call('GET', '/revise', null, old);
  check('old entries work without a migration', r.questions.length === 1 && r.questions[0].id === String(a._id) && r.next === shiftDate(today, 1), r);
  check('and can be answered', (await call('POST', `/revise/${a._id}`, { selected: a.answer }, old)).revision.step === 1);
  check('someone else’s isn’t yours', (await call('POST', `/revise/${qs[5]._id}`, { selected: 0 }, old)).status === 409);

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
