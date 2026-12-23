// Company-pattern mocks and the GATE General Aptitude mock: right mix, right
// time, enough questions in the bank, and GATE questions credited with their year.
const path = require('path');
const SERVER = require('path').resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

const EXPECTED = {
  'tcs-nqt-full-pattern-mock': { minutes: 75, mix: { quantitative: 20, logical: 20, verbal: 15 } },
  'infosys-full-pattern-mock': { minutes: 60, mix: { logical: 15, quantitative: 10, verbal: 20 } },
  'accenture-pattern-mock': { minutes: 60, mix: { verbal: 15, logical: 15, quantitative: 10, technical: 10 } },
  'capgemini-pattern-mock': { minutes: 60, mix: { quantitative: 15, logical: 15, verbal: 10, technical: 10 } },
  'wipro-pattern-mock': { minutes: 48, mix: { quantitative: 16, logical: 14, verbal: 22 } },
  'gate-general-aptitude-mock': { minutes: 30, mix: { 'gate-pyqs': 10 } },
};

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = require(path.join(SERVER, 'models/User'));
  const M = require(path.join(SERVER, 'models/Aptitude'));
  await M.AptitudeTestAttempt.syncIndexes();
  const { prepared } = require(path.join(SERVER, 'data/aptitudeQuestions'));
  const bank = prepared();
  await M.AptitudeQuestion.insertMany(bank.map(({ verify, ...q }) => ({ ...q, status: 'published' })));
  const tests = require(path.join(SERVER, 'data/aptitudeTests'));
  await M.AptitudeTest.insertMany(tests.map((t) => ({ ...t, status: 'published' })));
  const u = await User.collection.insertOne({ name: 'a', email: 'a@x.com', role: 'user' });
  const tok = jwt.sign({ id: String(u.insertedId) }, 'test-secret');
  const routes = require(path.join(SERVER, 'routes/aptitudeTestRoutes'));

  const app = express();
  app.use(express.json());
  app.use('/api/aptitude/tests', routes);
  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}/api/aptitude/tests`;
  const call = async (method, url) => {
    const res = await fetch(base + url, { method, headers: { Authorization: `Bearer ${tok}` } });
    return { status: res.status, data: await res.json() };
  };
  let fails = 0;
  const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };

  check('older TCS NQT and Infosys mocks are kept', ['tcs-nqt-aptitude-mock', 'infosys-placement-mock'].every((s) => tests.some((t) => t.slug === s)));
  check('all test slugs are unique', new Set(tests.map((t) => t.slug)).size === tests.length);

  const codeCat = new Map(bank.map((q) => [q.code, q.category]));
  for (const [slug, want] of Object.entries(EXPECTED)) {
    const def = tests.find((t) => t.slug === slug);
    const mix = {};
    (def?.sections || []).forEach((s) => { mix[s.category] = (mix[s.category] || 0) + s.count; });
    check(`${slug}: ${want.minutes} min, mix ${JSON.stringify(want.mix)}`, def && def.durationMinutes === want.minutes && JSON.stringify(mix) === JSON.stringify(want.mix), JSON.stringify(mix));
    // The bank must have enough questions for every section.
    const short = (def?.sections || []).filter((s) => bank.filter((q) => q.category === s.category && (!s.difficulty || q.difficulty === s.difficulty)).length < s.count);
    check(`${slug}: bank has enough questions for each section`, short.length === 0, short.map((s) => s.name).join(', '));
    const r = await call('POST', `/${slug}/start`);
    const exam = r.data.attemptId && (await call('GET', `/attempts/${r.data.attemptId}`)).data.exam;
    const got = {};
    (exam?.items || []).forEach((it) => { const c = codeCat.get(it.code); got[c] = (got[c] || 0) + 1; });
    const total = Object.values(want.mix).reduce((a, b) => a + b, 0);
    check(`${slug}: an attempt has ${total} questions in that mix, no repeats`, exam && exam.items.length === total && new Set(exam.items.map((i) => i.code)).size === total
      && Object.entries(want.mix).every(([c, n]) => got[c] === n), JSON.stringify(got));
    if (slug === 'gate-general-aptitude-mock') {
      check('GATE mock: every question shows its paper and year', exam.items.every((i) => /^GATE CSE (19|20)\d\d( · Set \d)?$/.test(i.source)), exam.items.map((i) => i.source).slice(0, 3).join(' | '));
      check('GATE mock: deadline is 30 minutes', new Date(exam.deadline) - new Date(exam.startedAt) === 30 * 60000);
      const res = await call('POST', `/attempts/${r.data.attemptId}/submit`);
      const items = res.data.result?.items || res.data.items || [];
      check('GATE mock: the solutions also show the year', items.length === 10 && items.every((i) => /^GATE CSE \d{4}/.test(i.source)), res.status);
    } else {
      check(`${slug}: non-GATE questions have no source line`, exam.items.every((i) => !i.source));
    }
  }

  const titles = bank.filter((q) => q.category === 'gate-pyqs');
  const bad = titles.filter((q) => !/^GATE CSE (19|20)\d\d( · Set \d)?$/.test(routes.pyqSource(q)));
  check(`every GATE question title gives a clean "GATE CSE year" source (${titles.length})`, bad.length === 0, bad.slice(0, 3).map((q) => q.title).join(' | '));

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
