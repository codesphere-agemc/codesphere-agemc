// The daily XP limit: the first 250 XP of a day count in full, the rest for less.
// Every section shares one limit, GitHub is left alone, and every total agrees.
// Usage (from server/): npm run test:leaderboard
process.env.OPEN_SOURCE_OFFLINE = '1';
process.env.CODE_RUNNER = 'off'; // so challenges can be marked as done
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, ids, load } = await start([
    ['/api/leaderboard', 'routes/leaderboardRoutes'], ['/api/badges', 'routes/badgeRoutes'],
    ['/api/aptitude', 'routes/aptitudeDailyRoutes'], ['/api/aptitude', 'routes/aptitudeRoutes'], ['/api/challenges', 'routes/challengeRoutes'], ['/api/projects', 'routes/projectRoutes'],
  ]);
  const mongoose = require('mongoose');
  const O = (id) => new mongoose.Types.ObjectId(id);
  const { DAILY_LIMIT, countedXp, countedSections } = load('utils/xpLimit');
  const { memberXp, xpOf, periodScores, xpGain } = load('utils/periodXp');
  const { dateInIndia, shiftDate, midnight } = load('utils/progress');
  const { birthdayXp, settle, recountBirthday } = load('utils/birthday');
  const { setGithubDataForTests } = load('utils/openSource');
  const Birthday = load('models/Birthday');
  const DebugProgress = load('models/DebugProgress');
  const ChallengeProgress = load('models/ChallengeProgress');
  const { AptitudeQuestion, AptitudeAttempt, AptitudeTestAttempt, AptitudeDailyAttempt, AptitudeProgress } = load('models/Aptitude');
  const { ReverseAttempt } = load('models/Reverse');
  const { BuildSubmission } = load('models/BuildChallenge');
  const { Project, GuidedProject } = load('models/Project');
  const { HuntProgress } = load('models/Hunt');
  const { CHALLENGES } = load('data/codingChallenges');

  // ---------- the formula ----------
  check('up to 250 counts in full', [0, 1, 249, 250].every((n) => countedXp(n) === n));
  check('after that, for less', countedXp(251) === 251 && countedXp(300) === 270 && countedXp(500) === 279 && countedXp(1000) === 282 && countedXp(6000) === 283);
  check('never above 283', countedXp(1e9) === 283);
  let falls = 0;
  for (let n = 1; n < 20000; n += 1) if (countedXp(n) < countedXp(n - 1) || countedXp(n) > n) falls += 1;
  check('earning more never lowers it, and never counts for more than was earned', falls === 0, falls);
  check('nothing odd for bad numbers', [undefined, null, NaN, -5].every((n) => countedXp(n) === 0));
  const shares = countedSections({ debug: 50, aptitude: 933, project: 17 });
  check('sections share what counts, in whole numbers that add up', Object.values(shares).reduce((a, b) => a + b) === 282 && Object.values(shares).every(Number.isInteger) && shares.aptitude > shares.debug, shares);

  // ---------- one limit for every section ----------
  const day = '2026-11-10';
  const noon = (d) => new Date(`${d}T12:00:00+05:30`);
  const insert = (Model, doc) => Model.collection.insertOne(doc);
  const person = (key, extra) => add('User', key, { name: `${key} Sen`, username: key, email: `${key}@x.test`, role: 'user', yearOfStudy: '2nd Year', collegeName: 'X', github: `https://github.com/${key}`, ...extra });
  const of = async (key, options) => xpOf(ids[key], options);
  const aptitude = (key, xp, at) => insert(AptitudeAttempt, { user: O(ids[key]), question: O(), xp, correct: true, mode: 'practice', createdAt: at });
  await person('all');
  const user = O(ids.all);
  const guided = O();
  await insert(GuidedProject, { _id: guided, level: 'Advanced', title: 'g' });
  await insert(DebugProgress, { user, completed: [{ bugId: 'x', correct: true, xp: 30, date: day, completedAt: noon(day) }] });
  await insert(ChallengeProgress, { user, solved: [{ challengeId: CHALLENGES[0].id, language: 'any', solvedAt: noon(day) }] });
  await insert(ReverseAttempt, { user, challenge: O(), kind: 'submit', score: 30, verdict: 'accepted', createdAt: noon(day) });
  await aptitude('all', 40, noon(day));
  await insert(AptitudeTestAttempt, { user, test: O(), xp: 100, status: 'submitted', submittedAt: noon(day) });
  await insert(AptitudeDailyAttempt, { user, day, xp: 30, answers: [], correctCount: 0, submittedAt: noon(day) });
  await insert(AptitudeProgress, { user, bonusXp: 160, goalsClaimed: [`${day}:answered5`, `${day}:answered10`] });
  await insert(BuildSubmission, { user, challenge: O(), status: 'passed', xp: 80, reviewedAt: noon(day) });
  await insert(Project, { owner: user, guided, status: 'published', publishedAt: noon(day), slug: 'a', title: 'a' });
  await insert(HuntProgress, { user, finishedAt: noon(day) });
  setGithubDataForTests({ pulls: Array.from({ length: 10 }, () => ({ merged_at: noon(day).toISOString(), user: { login: 'all', type: 'User' } })), contributors: [] });
  const raw = 30 + CHALLENGES[0].xp + 30 + 40 + 100 + 30 + 30 + 80 + 150 + 50;
  const all = await of('all');
  check('every section shares one limit', all.earned === raw && all.xp === countedXp(raw), [all, raw]);
  check('the sections add up to it', Object.values(all.sections).reduce((a, b) => a + b) === all.xp && Object.values(all.sections).every((xp) => xp > 0), all.sections);
  check('GitHub isn’t limited and uses none of it', all.github === 600 && all.mergedPRs === 10, all);

  // ---------- which day ----------
  await person('night');
  await aptitude('night', 250, new Date(`${day}T23:59:59+05:30`));
  await aptitude('night', 250, new Date('2026-11-11T00:00:00+05:30'));
  check('a new limit at midnight in India', (await of('night')).xp === 500);
  await person('grind');
  for (let i = 0; i < 5; i += 1) await aptitude('grind', 1000, noon(day));
  check('5,000 XP in a day counts as 283', (await of('grind')).xp === 283 && (await of('grind')).earned === 5000);

  // ---------- Reverse Coding: only what a day adds to the best score ----------
  await person('rev');
  const puzzle = O();
  const tries = [['2026-11-01', 10], ['2026-11-02', 5], ['2026-11-03', 30], ['2026-11-04', 30]];
  for (const [d, score] of tries) await insert(ReverseAttempt, { user: O(ids.rev), challenge: puzzle, kind: 'submit', score, verdict: 'wrong', createdAt: noon(d) });
  const revOn = async (d) => (await of('rev', { since: midnight(d), until: midnight(shiftDate(d, 1)) })).xp;
  check('a better score earns the difference, a worse one nothing', (await Promise.all(tries.map(([d]) => revOn(d)))).join() === '10,0,20,0' && (await of('rev')).xp === 30);

  // ---------- records without a date ----------
  await person('old');
  await insert(AptitudeProgress, { user: O(ids.old), bonusXp: 400 });
  check('old bonus XP without a date is kept as it is', (await of('old')).xp === 400);
  check('and is in no period', (await of('old', { since: midnight('2026-01-01') })).xp === 0);
  await person('twice');
  for (const d of ['2026-11-01', '2026-11-20']) await insert(Project, { owner: O(ids.twice), guided, status: 'published', publishedAt: noon(d), slug: d, title: d });
  check('a guided project counts once, on its first day', (await of('twice')).xp === 150 && (await of('twice', { since: midnight('2026-11-15') })).xp === 0);
  await person('bare');
  await insert(Project, { owner: O(ids.bare), guided, status: 'published', slug: 'b', title: 'b' });
  check('even without a date', (await of('bare')).xp === 150);

  // ---------- projects count on the day they were submitted ----------
  await person('proj');
  const proj = O(ids.proj);
  const reviewed = noon('2026-11-18');
  for (const d of ['2026-11-05', '2026-11-06']) await insert(BuildSubmission, { user: proj, challenge: O(), status: 'passed', xp: 200, submittedAt: noon(d), reviewedAt: reviewed });
  await insert(Project, { owner: proj, guided, status: 'published', submittedAt: noon('2026-11-07'), publishedAt: reviewed, slug: 'p', title: 'p' });
  const projOn = async (d) => (await of('proj', { since: midnight(d), until: midnight(shiftDate(d, 1)) })).xp;
  check('three approved on one day keep their own days', (await of('proj')).xp === 550 && (await Promise.all(['2026-11-05', '2026-11-06', '2026-11-07', '2026-11-18'].map(projOn))).join() === '200,200,150,0', await of('proj'));
  await insert(BuildSubmission, { user: proj, challenge: O(), status: 'submitted', xp: 0, submittedAt: noon('2026-11-05') });
  check('one still in review counts for nothing', await projOn('2026-11-05') === 200);
  // Through the real pages: submitted on the 8th, approved on the 18th, then edited and approved again.
  await person('rev2', { staffRoles: ['project-reviewer'] });
  await insert(GuidedProject, { _id: O(), level: 'Beginner', slug: 'g2', title: 'g2' });
  const g2 = (await GuidedProject.findOne({ slug: 'g2' }).lean())._id;
  await insert(Project, { owner: proj, guided: g2, sourceType: 'guided', status: 'pending_review', submittedAt: noon('2026-11-08'), slug: 'p2', title: 'p2', summary: 's', techStack: [], tags: [], members: [], tasks: [] });
  const p2 = async () => Project.findOne({ slug: 'p2' }).lean();
  const id = (await p2())._id;
  const approve = () => call('POST', `/projects/admin/${id}/review`, { decision: 'approve' }, 'rev2');
  check('no XP before it’s approved', await projOn('2026-11-08') === 0);
  const approved = await approve();
  check('approved: XP on the day it was submitted', approved.status === 200 && await projOn('2026-11-08') === 50, [approved, await p2()]);
  const edit = await call('PUT', `/projects/${id}`, { title: 'p2 better', summary: 'A better summary' }, 'proj');
  check('an edit sends it back to review with a new date', edit.status === 200 && (await p2()).status === 'pending_review' && (await p2()).submittedAt > noon('2026-11-08'), edit);
  await approve();
  check('and its XP stays on the first day', (await p2()).status === 'published' && await projOn('2026-11-08') === 50, await p2());
  // One approved before XP dates were kept, edited now.
  const old = (await Project.findOne({ slug: 'p' }).lean())._id;
  await Project.updateOne({ _id: old }, { $set: { sourceType: 'guided' } });
  await call('PUT', `/projects/${old}`, { title: 'p better', summary: 'A better summary' }, 'proj');
  await call('POST', `/projects/admin/${old}/review`, { decision: 'approve' }, 'rev2');
  check('the same for one approved before this', (await Project.findById(old).lean()).submittedAt > reviewed && await projOn('2026-11-07') === 150);

  // ---------- all time is the sum of its days ----------
  const total = await memberXp();
  const sum = new Map();
  for (let d = '2026-10-31'; d <= '2026-11-21'; d = shiftDate(d, 1)) {
    (await periodScores(midnight(d), midnight(shiftDate(d, 1)))).scores.forEach((xp, id) => sum.set(id, (sum.get(id) || 0) + xp));
  }
  check('days add up to all time', ['all', 'night', 'grind', 'rev', 'twice', 'proj'].every((k) => sum.get(ids[k]) === total.get(ids[k]).xp + total.get(ids[k]).github), [...sum]);
  const race = (await periodScores(midnight('2026-10-31'), midnight('2026-11-22'))).scores;
  check('and to the period they are in', ['all', 'night', 'grind', 'rev', 'twice', 'proj'].every((k) => race.get(ids[k]) === sum.get(ids[k])));

  // ---------- birthdays ----------
  await Birthday.collection.insertOne({ user: O(ids.grind), day, year: 2026, bonusXp: 10000, wishes: [] });
  check('a birthday triples what counts, even one saved before the limit', (await birthdayXp()).get(ids.grind) === 566);
  check('which is then saved again', await settle() === 1 && (await Birthday.findOne({ user: ids.grind }).lean()).bonusXp === 566 && await settle() === 0);

  await Birthday.collection.insertOne({ user: O(ids.proj), day: '2026-11-07', year: 2026, bonusXp: 0, limited: true, wishes: [] });
  await recountBirthday(ids.proj, noon('2026-11-07'));
  check('a project approved after the birthday still triples', (await birthdayXp()).get(ids.proj) === 300 && await settle() === 1);

  // ---------- every board agrees ----------
  const today = dateInIndia();
  await person('now');
  const oldest = shiftDate(today, -6);
  await aptitude('now', 400, new Date(midnight(oldest).getTime() + 1000));
  await aptitude('now', 400, new Date(midnight(oldest).getTime() - 1000));
  const rowOf = async (url) => (await call('GET', url)).data.rows.find((r) => r.name.startsWith('now') || r.name.startsWith('Now'));
  const one = countedXp(400);
  const [main, week, aptWeek, aptAll] = [await rowOf('/leaderboard'), await rowOf('/leaderboard/weekly'), await rowOf('/aptitude/leaderboard?period=week'), await rowOf('/aptitude/leaderboard?period=all')];
  check('main and aptitude boards', main.xp === 2 * one && main.aptitudeXp === 2 * one && aptAll.xp === 2 * one, [main.xp, aptAll.xp]);
  check('weekly boards use 7 whole days', week.xp === one && aptWeek.xp === one, [week.xp, aptWeek.xp]);
  check('level and badges page', (await call('GET', '/badges/me', null, 'now')).data.stats.xp === 2 * one);
  check('badge board', (await call('GET', '/badges/leaderboard', null, 'now')).data.leaderboard.find((r) => r.id === ids.now).xp === 2 * one);
  check('aptitude page', (await call('GET', '/aptitude/me', null, 'now')).data.summary.xp === 2 * one);

  // ---------- today's XP, and what an answer adds ----------
  check('today’s XP needs a sign-in', (await call('GET', '/leaderboard/today')).status === 401);
  const dayNow = async () => (await call('GET', '/leaderboard/today', null, 'now')).data;
  check('it starts at nothing', JSON.stringify(await dayNow()) === JSON.stringify({ earned: 0, counted: 0, limit: DAILY_LIMIT }), await dayNow());
  const question = async (code) => { const _id = O(); await insert(AptitudeQuestion, { _id, code, statement: 's', options: ['a', 'b'], answer: 0, difficulty: 'hard', category: 'c', topic: 't', status: 'published', explanation: 'e' }); return _id; };
  const [q0, q1, q2] = [await question('A-0'), await question('A-1'), await question('A-2')];
  const answer = async (q, selected = 0) => (await call('POST', `/aptitude/questions/${q}/answer`, { selected, seconds: 5 }, 'now')).data;
  check('a wrong answer adds nothing', (await answer(q0, 1)).gain === null);
  check('neither does a retry, once the solution was shown', (await answer(q0)).gain === null);
  const first = await answer(q1);
  check('under the limit, all of it', first.xp === 10 && first.gain.xp === 10 && first.gain.day.earned === 10, first.gain);
  await aptitude('now', 290, new Date());
  const later = await answer(q2);
  check('past it, only what it really added', later.xp === 10 && later.gain.earned === 10 && later.gain.xp === countedXp(310) - countedXp(300), later.gain);
  const solved = (await call('POST', `/challenges/${CHALLENGES[0].id}/done`, {}, 'now')).data;
  check('sections before it use up the limit for the next', solved.gain.earned === CHALLENGES[0].xp && solved.gain.xp === countedXp(310 + CHALLENGES[0].xp) - countedXp(310), solved.gain);
  check('the same challenge again adds nothing', (await call('POST', `/challenges/${CHALLENGES[0].id}/done`, {}, 'now')).data.gain === null);
  check('today’s XP shows it', JSON.stringify(await dayNow()) === JSON.stringify({ earned: 310 + CHALLENGES[0].xp, counted: countedXp(310 + CHALLENGES[0].xp), limit: DAILY_LIMIT }), await dayNow());

  // ---------- when a part can't load ----------
  const real = AptitudeAttempt.aggregate;
  const log = console.error;
  console.error = () => {};
  AptitudeAttempt.aggregate = () => Promise.reject(new Error('database is away'));
  check('a total is never shown short', await memberXp().then(() => false, () => true));
  check('an answer still goes through', await xpGain(ids.now, 'debug', 10) === null);
  AptitudeAttempt.aggregate = real;
  console.error = log;
  await finish();
});
