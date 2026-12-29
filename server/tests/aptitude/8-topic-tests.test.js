// Topic mini-tests: built from the bank, listed apart from the mock tests,
// linked from the topic page, and each attempt draws 10 questions of that topic.
const path = require('path');
const SERVER = require('path').resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = require(path.join(SERVER, 'models/User'));
  const M = require(path.join(SERVER, 'models/Aptitude'));
  await M.AptitudeTestAttempt.syncIndexes();
  const { prepared } = require(path.join(SERVER, 'data/aptitudeQuestions'));
  const bank = prepared();
  await M.AptitudeQuestion.insertMany(bank.map(({ verify, ...q }) => ({ ...q, status: 'published' })));
  const mocks = require(path.join(SERVER, 'data/aptitudeTests'));
  await M.AptitudeTest.insertMany(mocks.map((t) => ({ ...t, status: 'published' })));
  const { buildTopicTests, topicTestSlug } = require(path.join(SERVER, 'data/aptitudeTopicTests'));
  const topicTests = buildTopicTests(bank);
  await M.AptitudeTest.insertMany(topicTests.map((t) => ({ ...t, status: 'published' })));
  const u = await User.collection.insertOne({ name: 'a', email: 'a@x.com', role: 'user' });
  const tok = jwt.sign({ id: String(u.insertedId) }, 'test-secret');

  const app = express();
  app.use(express.json());
  app.use('/api/aptitude/tests', require(path.join(SERVER, 'routes/aptitudeTestRoutes')));
  app.use('/api/aptitude', require(path.join(SERVER, 'routes/aptitudeRoutes')));
  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}/api/aptitude`;
  const call = async (method, url, token = tok) => {
    const res = await fetch(base + url, { method, headers: token ? { Authorization: `Bearer ${token}` } : {} });
    return { status: res.status, data: await res.json() };
  };
  let fails = 0;
  const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };

  // Built from the bank
  const perTopic = {};
  bank.forEach((q) => { perTopic[q.topic] = (perTopic[q.topic] || 0) + 1; });
  check('one topic test per topic with 10+ questions (GATE PYQs left out)', topicTests.length > 50 && topicTests.every((t) => perTopic[t.sections[0].topics[0]] >= 10 && t.sections[0].category !== 'gate-pyqs'), topicTests.length);
  check('slugs are unique', new Set(topicTests.map((t) => t.slug)).size === topicTests.length);
  check('each is 10 questions in 10 minutes', topicTests.every((t) => t.sections[0].count === 10 && t.durationMinutes === 10 && t.kind === 'topic'));

  // Listing
  let r = await call('GET', '/tests', null);
  check('mock-test list leaves topic tests out', r.status === 200 && r.data.tests.length === mocks.length && !r.data.tests.some((t) => t.kind === 'topic'), r.data.tests?.length);
  r = await call('GET', '/tests?kind=topic', null);
  check('?kind=topic lists only topic tests', r.status === 200 && r.data.tests.length === topicTests.length && r.data.tests.every((t) => t.kind === 'topic' && t.questionCount === 10));

  // Topic page
  r = await call('GET', '/topics/percentage', null);
  check('topic page links its test', r.data.test?.slug === topicTestSlug('percentage') && r.data.test.questionCount === 10 && r.data.test.durationMinutes === 10, JSON.stringify(r.data.test));
  const thin = Object.keys(perTopic).find((t) => perTopic[t] < 10);
  if (thin) {
    r = await call('GET', `/topics/${thin}`, null);
    check(`thin topic (${thin}) has no test`, r.status !== 200 || r.data.test === null);
  }
  await M.AptitudeTest.updateOne({ slug: topicTestSlug('percentage') }, { status: 'draft' });
  r = await call('GET', '/topics/percentage', null);
  check('a test an admin set to draft is not linked', r.data.test === null);
  await M.AptitudeTest.updateOne({ slug: topicTestSlug('percentage') }, { status: 'published' });

  // Taking one
  const slug = topicTestSlug('percentage');
  r = await call('POST', `/tests/${slug}/start`);
  check('signed-in student can start a topic test', r.status === 200 || r.status === 201, r.status);
  const id = r.data.attemptId;
  r = await call('GET', `/tests/attempts/${id}`);
  const items = r.data.exam?.items || [];
  const byId = new Map((await M.AptitudeQuestion.find({ code: { $in: items.map((i) => i.code) } }).select('code topic').lean()).map((q) => [q.code, q.topic]));
  check('it has 10 questions', items.length === 10, items.length);
  check('all from that topic', byId.size === 10 && [...byId.values()].every((t) => t === 'percentage'), JSON.stringify([...new Set(byId.values())]));
  r = await call('POST', `/tests/attempts/${id}/submit`);
  check('it can be submitted', r.status === 200, r.status);
  r = await call('POST', `/tests/${slug}/start`);
  check('it can be retaken (no attempt limit)', (r.status === 200 || r.status === 201) && r.data.attemptId !== id);

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
