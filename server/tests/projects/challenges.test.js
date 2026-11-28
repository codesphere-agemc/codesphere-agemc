// Build Challenges: permissions, start/submit, rubric review, XP once,
// badges and the leaderboard, plus guided-project XP.
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');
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
  const UserBadge = require(path.join(SERVER, 'models/UserBadge'));
  const { BuildChallenge, BuildSubmission } = require(path.join(SERVER, 'models/BuildChallenge'));
  const { Project, GuidedProject } = require(path.join(SERVER, 'models/Project'));
  await Promise.all([BuildChallenge.syncIndexes(), BuildSubmission.syncIndexes(), UserBadge.syncIndexes()]);
  await BuildChallenge.insertMany(require(path.join(SERVER, 'data/buildChallenges')));
  await BuildChallenge.create({ slug: 'draft-one', title: 'Draft', status: 'draft', rubric: [{ criterion: 'x', points: 5 }] });

  const mk = async (name, extra = {}) => {
    const u = await User.collection.insertOne({ name, email: `${name}@x.com`, role: 'user', yearOfStudy: '2nd Year', ...extra });
    return { id: u.insertedId, tok: jwt.sign({ id: String(u.insertedId) }, 'test-secret') };
  };
  const S = await mk('Sana');
  const T = await mk('Tara');
  const R = await mk('Rev', { staffRoles: ['project-reviewer'] });

  const app = express();
  app.use(express.json());
  app.use('/api/projects/challenges', require(path.join(SERVER, 'routes/buildChallengeRoutes')));
  app.use('/api/leaderboard', require(path.join(SERVER, 'routes/leaderboardRoutes')));
  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  const call = async (method, url, body, token = S.tok) => {
    const res = await fetch(base + url, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  let fails = 0;
  const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };

  // ----- Browsing -----
  let r = await call('GET', '/projects/challenges', null, null);
  check('guests see the 10 published challenges, not drafts', r.status === 200 && r.data.items.length === 10 && !r.data.items.some((c) => c.slug === 'draft-one'), r.data.items?.length);
  r = await call('GET', '/projects/challenges?type=debugging');
  check('type filter', r.data.items.length === 2 && r.data.items.every((c) => c.type === 'debugging'));
  r = await call('GET', '/projects/challenges?difficulty=Hard');
  check('difficulty filter', r.data.items.every((c) => c.difficulty === 'Hard') && r.data.items.length === 2);
  r = await call('GET', '/projects/challenges/url-shortener-api', null, null);
  check('detail shows rubric and pass mark', r.data.challenge.rubric.length === 5 && r.data.challenge.maxScore === 20 && r.data.challenge.passScore === 14);
  r = await call('GET', '/projects/challenges/draft-one');
  check('draft is hidden', r.status === 404);

  // ----- Start / submit -----
  r = await call('POST', '/projects/challenges/url-shortener-api/start', null, null);
  check('starting needs sign-in', r.status === 401);
  const [a1, a2] = await Promise.all([call('POST', '/projects/challenges/url-shortener-api/start'), call('POST', '/projects/challenges/url-shortener-api/start')]);
  check('double start gives one attempt', a1.data.attempt.id === a2.data.attempt.id && (await BuildSubmission.countDocuments()) === 1);
  r = await call('POST', '/projects/challenges/url-shortener-api/submit', { repoUrl: 'https://gitlab.com/x/y' });
  check('only GitHub repo links accepted', r.status === 400);
  r = await call('POST', '/projects/challenges/url-shortener-api/submit', { repoUrl: 'https://github.com/sana/shortener', notes: 'Used Express' });
  const subId = r.data.attempt.id;
  check('submit moves the attempt to submitted', r.data.attempt.status === 'submitted' && r.data.attempt.repoUrl === 'https://github.com/sana/shortener');
  r = await call('POST', '/projects/challenges/url-shortener-api/submit', { repoUrl: 'https://github.com/sana/other' });
  check('cannot submit again while under review', r.status === 409);
  r = await call('GET', '/projects/challenges?status=submitted');
  check('status filter shows it as submitted', r.data.items.length === 1 && r.data.items[0].my.status === 'submitted');

  // ----- Review -----
  const scoresOf = (pts) => pts.map((p) => ({ points: p, comment: '' }));
  r = await call('GET', '/projects/challenges/admin/queue');
  check('students cannot see the review queue', r.status === 403);
  r = await call('GET', '/projects/challenges/admin/queue', null, R.tok);
  check('reviewer sees the submission', r.data.items.length === 1 && r.data.pending === 1 && r.data.items[0].challenge.rubric.length === 5);
  r = await call('POST', `/projects/challenges/admin/submissions/${subId}/review`, { decision: 'pass', scores: scoresOf([6, 4]) }, R.tok);
  check('every rubric item must be scored', r.status === 400);
  r = await call('POST', `/projects/challenges/admin/submissions/${subId}/review`, { decision: 'pass', scores: scoresOf([9, 4, 4, 3, 3]) }, R.tok);
  check('points above an item maximum refused', r.status === 400);
  r = await call('POST', `/projects/challenges/admin/submissions/${subId}/review`, { decision: 'pass', scores: scoresOf([3, 2, 2, 2, 2]) }, R.tok);
  check('pass below 70% refused', r.status === 400 && /14 of 20/.test(r.data.message), r.data.message);
  r = await call('POST', `/projects/challenges/admin/submissions/${subId}/review`, { decision: 'return', scores: scoresOf([3, 2, 2, 2, 2]), feedback: '' }, R.tok);
  check('return needs feedback', r.status === 400);
  r = await call('POST', `/projects/challenges/admin/submissions/${subId}/review`, { decision: 'return', scores: scoresOf([3, 2, 2, 2, 2]), feedback: 'Redirect returns 500 for unknown codes.' }, R.tok);
  check('return works', r.data.submission.status === 'returned' && r.data.submission.score === 11 && r.data.submission.xp === 0);
  r = await call('POST', `/projects/challenges/admin/submissions/${subId}/review`, { decision: 'pass', scores: scoresOf([6, 4, 4, 3, 3]) }, R.tok);
  check('an attempt is reviewed only once', r.status === 409);

  r = await call('POST', '/projects/challenges/url-shortener-api/submit', { repoUrl: 'https://github.com/sana/shortener' });
  const sub2 = r.data.attempt.id;
  check('resubmit after return makes attempt 2', r.data.attempt.attempt === 2 && r.data.attempt.status === 'submitted');
  const [p1, p2] = await Promise.all([
    call('POST', `/projects/challenges/admin/submissions/${sub2}/review`, { decision: 'pass', scores: scoresOf([6, 4, 3, 3, 2]), feedback: 'Nice work' }, R.tok),
    call('POST', `/projects/challenges/admin/submissions/${sub2}/review`, { decision: 'pass', scores: scoresOf([6, 4, 3, 3, 2]), feedback: 'Nice work' }, R.tok),
  ]);
  const ok = [p1, p2].find((x) => x.status === 200);
  check('double review: one wins', [p1.status, p2.status].sort().join() === '200,409');
  check('pass pays the challenge XP', ok.data.submission.status === 'passed' && ok.data.submission.xp === 40 && ok.data.submission.score === 18);

  // Third attempt after passing: no more XP.
  await call('POST', '/projects/challenges/url-shortener-api/start');
  r = await call('POST', '/projects/challenges/url-shortener-api/submit', { repoUrl: 'https://github.com/sana/shortener-v2' });
  r = await call('POST', `/projects/challenges/admin/submissions/${r.data.attempt.id}/review`, { decision: 'pass', scores: scoresOf([6, 4, 4, 3, 3]) }, R.tok);
  check('passing again pays no extra XP', r.data.submission.status === 'passed' && r.data.submission.xp === 0);

  r = await call('GET', '/projects/challenges/url-shortener-api');
  check('detail shows attempts and passed state', r.data.challenge.my.status === 'passed' && r.data.attempts.length === 3 && r.data.attempts.find((a) => a.status === 'returned').feedback.includes('500'));

  // Solutions: visible to passers only.
  await call('POST', '/projects/challenges/url-shortener-api/submit', { repoUrl: 'https://github.com/tara/short' }, T.tok);
  const tSub = (await BuildSubmission.findOne({ user: T.id }).lean())._id;
  await call('POST', `/projects/challenges/admin/submissions/${tSub}/review`, { decision: 'pass', scores: scoresOf([6, 4, 4, 3, 3]) }, R.tok);
  r = await call('GET', '/projects/challenges/url-shortener-api');
  check('passers see other passing repos', r.data.solutions.length === 1 && r.data.solutions[0].repoUrl.includes('tara'));
  await call('POST', '/projects/challenges/rate-limiter/start', null, T.tok);
  const freshUser = await mk('Uma');
  r = await call('GET', '/projects/challenges/url-shortener-api', null, freshUser.tok);
  check('non-passers see no solutions', r.data.solutions.length === 0);

  // ----- XP, badges, leaderboard, guided XP -----
  const badges = (await UserBadge.find({ user: S.id }).lean()).map((b) => b.badgeId);
  check('First Build badge awarded on pass', badges.includes('first-build'), badges.join(','));
  const g = await GuidedProject.create({ slug: 'g1', title: 'Guided One', level: 'Intermediate', milestones: [] });
  await Project.collection.insertOne({ slug: 'sana-g1', title: 'Guided One', owner: S.id, guided: g._id, status: 'published', sourceType: 'guided', createdAt: new Date() });
  await Project.collection.insertOne({ slug: 'sana-g1-copy', title: 'Guided One again', owner: S.id, guided: g._id, status: 'published', sourceType: 'guided', createdAt: new Date() });
  await Project.collection.insertOne({ slug: 'sana-g1-draft', title: 'Draft', owner: S.id, guided: g._id, status: 'pending_review', sourceType: 'guided', createdAt: new Date() });
  r = await call('GET', '/leaderboard');
  const sana = r.data.rows.find((x) => x.name === 'Sana');
  check('leaderboard XP = challenge 40 + guided 100 (counted once)', sana && sana.projectXp === 140 && sana.xp === 140, sana && `${sana.xp}/${sana.projectXp}`);

  // ----- Admin challenge management -----
  r = await call('POST', '/projects/challenges/admin/challenges', { title: 'New One', minutes: 30, xp: 40, rubric: [{ criterion: 'Works', points: 10 }] });
  check('students cannot create challenges', r.status === 403);
  r = await call('POST', '/projects/challenges/admin/challenges', { title: 'New One', minutes: 30, xp: 40, rubric: [] }, R.tok);
  check('rubric required', r.status === 400);
  r = await call('POST', '/projects/challenges/admin/challenges', { title: 'New One', minutes: 30, xp: 40, status: 'published', rubric: [{ criterion: 'Works', points: 10 }], requirements: 'Line one\nLine two' }, R.tok);
  const created = r.data.challenge;
  check('reviewer creates a challenge', r.status === 201 && created.slug === 'new-one' && created.requirements.length === 2);
  r = await call('POST', '/projects/challenges/admin/challenges', { title: 'New One', minutes: 30, xp: 40, rubric: [{ criterion: 'Works', points: 10 }] }, R.tok);
  check('duplicate link name refused', r.status === 409);
  r = await call('DELETE', `/projects/challenges/admin/challenges/${created.id}`, null, R.tok);
  check('unused challenge deleted', r.data.deleted === true);
  const shortener = await BuildChallenge.findOne({ slug: 'url-shortener-api' }).lean();
  r = await call('DELETE', `/projects/challenges/admin/challenges/${shortener._id}`, null, R.tok);
  check('attempted challenge archived, not deleted', r.data.archived === true && (await BuildChallenge.findById(shortener._id)).status === 'archived');
  r = await call('PUT', `/projects/challenges/admin/challenges/${shortener._id}`, { ...shortener, status: 'published', summary: 'Edited' }, R.tok);
  check('editing a starter challenge marks it edited', r.data.challenge.summary === 'Edited' && Boolean(r.data.challenge.createdBy));

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
