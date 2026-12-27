// The 2026 changelog: on and off, what counts, months and days in India time,
// nothing after midnight on 31 December, and a member's numbers stay their own.
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
process.env.OPEN_SOURCE_OFFLINE = '1';
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && extra !== '' ? `  (${JSON.stringify(extra)})` : ''}`); };
const ist = (local) => new Date(`${local}+05:30`);
const id = () => new mongoose.Types.ObjectId();

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const model = (file, name) => { const m = require(path.join(SERVER, 'models', file)); return name ? m[name] : m; };
  const insert = (Model, docs) => Model.collection.insertMany(docs);
  const { setGithubDataForTests } = require(path.join(SERVER, 'utils/openSource'));

  const [asha, ravi, neha, admin, late] = Array.from({ length: 5 }, id);
  await insert(model('User'), [
    { _id: asha, name: 'Asha Roy', email: 'a@x.com', role: 'user', createdAt: ist('2026-11-02T10:00:00'), githubConnection: { login: 'asha-gh' } },
    { _id: ravi, name: 'Ravi Das', email: 'r@x.com', role: 'user', createdAt: ist('2026-11-20T10:00:00') },
    { _id: neha, name: 'Neha Sen', email: 'n@x.com', role: 'user', createdAt: ist('2026-12-20T10:00:00') },
    { _id: late, name: 'Late Joiner', email: 'l@x.com', role: 'user', createdAt: ist('2027-01-02T10:00:00') },
  ]);
  await insert(model('Admin'), [{ _id: admin, name: 'Ada', email: 'ada@x.com', role: 'admin' }]);

  const fix = (local, correct = true) => ({ bugId: 'py-undefined', picked: 0, correct, xp: 10, date: local.slice(0, 10), completedAt: ist(local) });
  await insert(model('DebugProgress'), [
    { user: asha, completed: [
      fix('2026-11-30T23:30:00'), fix('2026-12-01T21:10:00'), fix('2026-12-02T21:20:00'), fix('2026-12-03T21:20:00', false),
      fix('2026-12-31T23:59:59'), fix('2027-01-01T00:00:00'), // one second apart, only the first is 2026
    ] },
    { user: ravi, completed: [fix('2026-12-10T09:00:00')] },
  ]);
  await insert(model('ChallengeProgress'), [{ user: asha, solved: [{ challengeId: 'x', language: 'python', solvedAt: ist('2026-12-02T21:40:00') }] }]);
  const [c1, q1, q2] = Array.from({ length: 3 }, id);
  const sent = (local, verdict) => ({ user: asha, challenge: c1, kind: 'submit', verdict, score: 10, createdAt: ist(local) });
  await insert(model('Reverse', 'ReverseAttempt'), [sent('2026-12-05T21:00:00', 'wrong'), sent('2026-12-05T21:30:00', 'accepted'), sent('2026-12-06T21:30:00', 'accepted')]);
  const tried = (question, correct, local) => ({ user: asha, question, correct, xp: 0, mode: 'practice', createdAt: ist(local) });
  await insert(model('Aptitude', 'AptitudeAttempt'), [tried(q1, false, '2026-12-05T21:01:00'), tried(q1, true, '2026-12-05T21:02:00'), tried(q1, true, '2026-12-05T21:03:00'), tried(q2, true, '2026-12-05T21:04:00')]);
  await insert(model('Aptitude', 'AptitudeTestAttempt'), [{ user: asha, status: 'submitted', submittedAt: ist('2026-12-08T18:00:00') }, { user: asha, status: 'in-progress' }]);
  const [thread, reply, own] = Array.from({ length: 3 }, id);
  await insert(model('Forum', 'ForumThread'), [
    { _id: thread, author: ravi, status: 'visible', acceptedReply: reply, createdAt: ist('2026-12-09T10:00:00') },
    { author: asha, status: 'visible', acceptedReply: own, createdAt: ist('2026-12-09T11:00:00') },
    { author: asha, status: 'removed', createdAt: ist('2026-12-09T12:00:00') },
  ]);
  await insert(model('Forum', 'ForumReply'), [
    { _id: reply, thread, author: asha, status: 'visible', createdAt: ist('2026-12-09T10:30:00') },
    { _id: own, thread: id(), author: asha, status: 'visible', createdAt: ist('2026-12-09T11:30:00') },
  ]);
  const event = id();
  await insert(model('Event'), [{ _id: event, title: 'Git Workshop', date: ist('2026-11-15T10:00:00') }]);
  await insert(model('Attendance'), [{ event, user: asha, status: 'present' }, { event, user: ravi, status: 'absent' }]);
  await insert(model('UserBadge'), [{ user: asha, badgeId: 'first-fix', earnedAt: ist('2026-11-30T23:30:00') }, { user: asha, badgeId: 'gone', earnedAt: ist('2026-11-30T23:30:00') }]);
  const pr = (login, merged_at, type = 'User') => ({ user: { login, type }, merged_at });
  setGithubDataForTests({ pulls: [pr('Asha-GH', '2026-12-12T10:00:00Z'), pr('asha-gh', '2026-12-31T19:00:00Z'), pr('stranger', '2026-12-12T10:00:00Z'), pr('bot', '2026-12-12T10:00:00Z', 'Bot'), pr('asha-gh', null)] });

  const app = express();
  app.use(express.json());
  app.use('/api/changelog', require(path.join(SERVER, 'routes/changelogRoutes')));
  const server = app.listen(0);
  const token = (who) => jwt.sign({ id: String(who) }, 'test-secret');
  const call = async (method, url, body, who) => {
    const res = await fetch(`http://localhost:${server.address().port}/api/changelog${url}`, {
      method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${token(who)}` } : {}) }, body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  const realNow = Date.now;
  let shift = ist('2026-12-31T23:58:00').getTime() - realNow();
  Date.now = () => realNow() + shift;

  // ---------- on and off ----------
  check('off at first, for members and guests', (await call('GET', '', null, asha)).data.open === false && (await call('GET', '')).data.open === false);
  check('an admin can look first', (await call('GET', '', null, admin)).data.enabled === false && (await call('GET', '', null, admin)).data.open === true);
  check('only an admin can turn it on', (await call('PUT', '/admin', { enabled: true }, asha)).status === 403 && (await call('PUT', '/admin', { enabled: true })).status === 401 && (await call('PUT', '/admin', { enabled: 'yes' }, admin)).status === 400);
  await call('PUT', '/admin', { enabled: true }, admin);
  check('on', (await call('GET', '/status')).data.enabled === true);

  // ---------- a member ----------
  const { data } = await call('GET', '', null, asha);
  const { mine, club } = data;
  check('bugs fixed and missed, up to midnight', mine.totals.bugs === 4 && mine.totals.missed === 1, mine.totals);
  check('a solved challenge counts once, however often', mine.totals.reverse === 1 && mine.totals.challenges === 1, mine.totals);
  check('aptitude: different questions right, not answers', mine.totals.aptitude === 2 && mine.totals.answered === 4, mine.totals);
  check('only finished mock tests', mine.totals.tests === 1);
  check('forum: visible posts, and answers accepted by others', mine.totals.posts === 3 && mine.totals.answers === 1, mine.totals);
  check('events attended, by name', mine.totals.events === 1 && mine.events.join() === 'Git Workshop');
  check('badges that still exist', mine.totals.badges === 1 && mine.badges.join() === 'First Fix', mine.badges);
  check('pull requests merged in 2026, India time', mine.totals.pulls === 1, mine.totals);
  check('months in order, by India time', mine.months.map((m) => m.month).join() === '2026-11,2026-12' && mine.months[0].counts.bugs === 1 && mine.months[1].counts.bugs === 3, mine.months);
  check('days: 11:30 PM belongs to that day', mine.days['2026-11-30'] === 1 && mine.days['2026-12-31'] === 1 && !mine.days['2027-01-01'], mine.days);
  check('longest run of days', mine.bestRun === 4, mine.bestRun); // 30 Nov to 3 Dec
  check('busiest day and hour', mine.busiest.day === '2026-12-05' && mine.busiest.count === 5 && mine.hour === 21, [mine.busiest, mine.hour]);
  check('XP of 2026 only, with a level', mine.xp >= 60 && mine.xp < 200 && mine.level === 'Explorer', [mine.xp, mine.level]);

  const quiet = (await call('GET', '', null, neha)).data.mine;
  check('a new member with nothing yet', quiet.name === 'Neha Sen' && quiet.activeDays === 0 && quiet.busiest === null && quiet.hour === null && quiet.level === null && !quiet.months.length, quiet);

  // ---------- the club ----------
  check('club: everyone together', club.totals.bugs === 5 && club.totals.posts === 4 && club.totals.pulls === 2 && club.members === 3, [club.totals, club.members]);
  check('club: who joined, month by month', club.months.map((m) => [m.month, m.counts.joined]).join(';') === '2026-11,2;2026-12,1', club.months);
  const guest = (await call('GET', '')).data;
  check('guests get the club only, with no names', !guest.mine && guest.club.totals.bugs === 5 && !/Asha|Ravi|Neha|x\.com/.test(JSON.stringify(guest)));
  check('nor do members see each other', !/Ravi|Neha|x\.com/.test(JSON.stringify(data)));
  check('an admin account sees the club', !(await call('GET', '', null, admin)).data.mine);

  // ---------- after midnight ----------
  check('still 2026 just before midnight', data.final === false);
  shift += 3 * 60000;
  const after = (await call('GET', '', null, asha)).data;
  check('final after midnight, same numbers', after.final === true && JSON.stringify(after.mine) === JSON.stringify(mine));
  await call('PUT', '/admin', { enabled: false }, admin);
  check('off again', (await call('GET', '', null, asha)).data.open === false);

  Date.now = realNow;
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  console.log(fails ? `\n${fails} FAILED` : '\nAll changelog checks passed.');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
