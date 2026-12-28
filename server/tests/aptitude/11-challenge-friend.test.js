// Challenge a friend: one go each, hidden answers and scores, expiry, no XP.
// Usage (from server/): npm run test:aptitude
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, goTo, ids, load } = await start([['/api/aptitude-challenges', 'routes/friendChallengeRoutes']]);
  const { AptitudeQuestion, AptitudeAttempt, AptitudeProgress } = load('models/Aptitude');
  const Challenge = load('models/FriendChallenge');
  const Notification = load('models/Notification');
  await add('Admin', 'admin', { name: 'Ada', email: 'a@x.com', role: 'admin' });
  for (const k of ['riya', 'dev', 'git', 'slow']) await add('User', k, { name: k, username: k, email: `${k}@private.test`, role: 'user', staffRoles: [] }); // eslint-disable-line no-await-in-loop
  const q = (topic, n, status = 'published') => ({ code: `${topic}-${n}-${status}`, statement: `Question ${n}`, category: 'quantitative', topic, options: ['a', 'b', 'c'], answer: 1, explanation: `SECRET-${n}`, shortcut: 'SHORT', status });
  await AptitudeQuestion.insertMany([...Array.from({ length: 8 }, (_, n) => q('percentage', n)), ...Array.from({ length: 4 }, (_, n) => q('average', n)), q('average', 9, 'draft')]);
  goTo('2027-01-10T10:00:00Z');

  // ---------- starting ----------
  check('needs a member account', (await call('POST', '/aptitude-challenges', { topic: 'percentage' })).status === 401 && (await call('POST', '/aptitude-challenges', { topic: 'percentage' }, 'admin')).status === 403);
  check('needs a real topic with five questions', (await Promise.all(['nope', undefined, { $ne: '' }].map((topic) => call('POST', '/aptitude-challenges', { topic }, 'riya')))).every((r) => r.status === 400) && (await call('POST', '/aptitude-challenges', { topic: 'average' }, 'riya')).status === 409);
  check('topics offered have five questions', (await call('GET', '/aptitude-challenges/topics')).data.topics.join() === 'percentage');
  const { code } = (await call('POST', '/aptitude-challenges', { topic: 'percentage' }, 'riya')).data;
  const at = `/aptitude-challenges/${code}`;
  const saved = await Challenge.findOne({ code }).lean();
  check('five different questions', new Set(saved.questions.map(String)).size === 5);
  let r = await call('GET', at);
  check('a guest sees who and what, no questions', r.data.challenge.by === 'riya' && r.data.challenge.topicName === 'Percentage' && !r.data.challenge.questions && !r.data.challenge.players, r.data);
  check('wrong links', (await call('GET', '/aptitude-challenges/aaaaaaaaaa')).status === 404 && (await call('GET', '/aptitude-challenges/x')).status === 404);
  check('can’t send before starting', (await call('POST', `${at}/submit`, { answers: [1, 1, 1, 1, 1] }, 'riya')).status === 409);

  // ---------- playing ----------
  const began = await Promise.all([1, 2].map(() => call('POST', `${at}/start`, {}, 'riya')));
  check('a double tap gives one go', began.every((x) => x.data.challenge.state === 'started') && (await Challenge.findOne({ code }).lean()).players.length === 1);
  check('no answers while playing', !/SECRET|SHORT|"answer"/.test(JSON.stringify(began[0].data)));
  goTo('2027-01-10T10:01:00Z');
  r = (await call('POST', `${at}/submit`, { answers: [1, 1, 1, 0, null], seconds: 1 }, 'riya')).data.challenge;
  check('marked here, timed here', r.state === 'done' && r.players[0].correct === 3 && Math.abs(r.players[0].seconds - 60) <= 2, r.players);
  check('answers shown afterwards', r.questions.every((x) => x.answer === 1 && x.explanation.startsWith('SECRET')) && r.questions[3].selected === 0 && r.questions[4].selected === -1);
  await call('POST', `${at}/submit`, { answers: [1, 1, 1, 1, 1] }, 'riya');
  check('one go each', (await call('GET', at, null, 'riya')).data.challenge.players[0].correct === 3 && (await call('POST', `${at}/start`, {}, 'riya')).data.challenge.state === 'done');

  // ---------- the friend ----------
  r = (await call('GET', at, null, 'dev')).data.challenge;
  check('the score is hidden before you play', r.state === 'new' && !JSON.stringify(r).includes('correct'));
  r = (await call('POST', `${at}/start`, {}, 'dev')).data.challenge;
  check('the same five, in order, no score yet', r.questions.map((x) => x.id).join() === saved.questions.map(String).join() && !r.players);
  goTo('2027-01-10T10:01:40Z');
  r = (await call('POST', `${at}/submit`, { answers: [1, 1, 1, 'x', 99] }, 'dev')).data.challenge;
  check('level on score, faster wins', r.players.map((p) => p.name).join() === 'dev,riya' && r.players[0].you, r.players);
  check('the sender is told once, without the score', await Notification.countDocuments({ user: ids.riya, type: 'challenge' }) === 1 && !/3/.test((await Notification.findOne({ user: ids.riya }).lean()).body));
  check('no email address anywhere', !JSON.stringify(r).includes('private.test'));

  // ---------- running out of time ----------
  await call('POST', `${at}/start`, {}, 'slow');
  check('someone still playing is counted, not named', (await call('GET', at, null, 'dev')).data.challenge.playing === 1);
  goTo('2027-01-10T10:07:00Z');
  r = (await call('POST', `${at}/submit`, { answers: [1, 1, 1, 1, 1] }, 'slow')).data.challenge;
  check('late answers don’t count', r.state === 'done' && r.players.find((p) => p.you).correct === 0 && r.players.find((p) => p.you).seconds === 300, r.players);
  await call('POST', `${at}/start`, {}, 'git');
  goTo('2027-01-10T10:20:00Z');
  check('leaving without sending was your go', (await call('GET', at, null, 'git')).data.challenge.state === 'done');

  // ---------- no XP ----------
  const progress = await AptitudeProgress.find().lean();
  check('no XP and no practice record', !(await AptitudeAttempt.countDocuments()) && progress.every((p) => !p.bonusXp && !p.streak));
  const mineP = progress.find((p) => String(p.user) === ids.riya);
  check('wrong ones go to the mistake notebook, shown ones earn nothing later', mineP.mistakes.length === 1 && mineP.revealed.length === 2, mineP);

  // ---------- list, expiry, limits ----------
  r = (await call('GET', '/aptitude-challenges', null, 'riya')).data.challenges;
  check('my challenges', r.length === 1 && r[0].mine && r[0].correct === 3 && r[0].others === 3, r);
  await Challenge.updateOne({ code }, { $pull: { players: { user: (await Challenge.findOne({ code }).lean()).players[3].user } } });
  goTo('2027-01-17T10:01:00Z');
  check('the link closes after 7 days', (await call('POST', `${at}/start`, {}, 'git')).status === 410 && !(await call('GET', at, null, 'git')).data.challenge.open);
  check('players still see the scores', (await call('GET', at, null, 'dev')).data.challenge.players.length === 3);
  const made = [];
  for (let i = 0; i < 11; i += 1) made.push((await call('POST', '/aptitude-challenges', { topic: 'percentage' }, 'dev')).status); // eslint-disable-line no-await-in-loop
  check('ten a day', made.filter((s) => s === 201).length === 10 && made[10] === 429, made);
  const other = await Challenge.findOne({ creator: ids.dev }).lean();
  await Challenge.updateOne({ _id: other._id }, { $set: { players: Array.from({ length: 20 }, () => ({ user: new (require('mongoose').Types.ObjectId)(), startedAt: new Date(), finishedAt: new Date() })) } });
  check('twenty people at most', (await call('POST', `/aptitude-challenges/${other.code}/start`, {}, 'git')).status === 409);
  await load('utils/friendChallenges').forget(ids.dev);
  check('a deleted account takes its own with it', await Challenge.countDocuments() === 1 && (await call('GET', at, null, 'riya')).data.challenge.players.length === 2);
  await finish();
});
