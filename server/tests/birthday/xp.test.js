// Triple XP on a birthday: every section, every total, once a year.
// Usage (from server/): npm run test:birthday
process.env.OPEN_SOURCE_OFFLINE = '1';
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, ids, load } = await start([['/api/leaderboard', 'routes/leaderboardRoutes']]);
  const mongoose = require('mongoose');
  const O = () => new mongoose.Types.ObjectId();
  const { dateInIndia, shiftDate } = load('utils/progress');
  const { birthDaysOn, isBirthday, birthdayToday, birthdayXp, settle, midnight } = load('utils/birthday');
  const { periodScores } = load('utils/periodXp');
  const { syncBadges } = load('utils/badges');
  const { countedXp } = load('utils/xpLimit');
  const { setGithubDataForTests } = load('utils/openSource');
  const Birthday = load('models/Birthday');
  const User = load('models/User');

  // ---------- which day ----------
  check('29 February moves to the 28th', birthDaysOn('2027-02-28').join() === '02-28,02-29' && birthDaysOn('2028-02-28').join() === '02-28' && birthDaysOn('2028-02-29').join() === '02-29');
  check('years without a leap day at the century', birthDaysOn('2100-02-28').length === 2);
  check('the year doesn’t matter, an unreadable date never matches', isBirthday('2005-06-15', '2027-06-15') && !isBirthday('2005-06-15', '2027-06-14') && !isBirthday('15/06/2005', '2027-06-15') && !isBirthday(undefined, '2027-06-15'));

  // ---------- one in every section ----------
  const today = dateInIndia();
  const at = new Date();
  const before = new Date(midnight(today).getTime() - 1000);
  const person = (key, extra) => add('User', key, { name: `${key} Sen`, username: key, email: `${key}@x.test`, role: 'user', yearOfStudy: '2nd Year', collegeName: 'X', github: `https://github.com/${key}`, ...extra });
  await person('bday', { dateOfBirth: `2005-${today.slice(5)}` });
  await person('other', { dateOfBirth: `2005-${shiftDate(today, 40).slice(5)}` });
  const insert = (Model, doc) => Model.collection.insertOne(doc);
  const { BuildSubmission, BuildChallenge } = load('models/BuildChallenge');
  const { Project, GuidedProject } = load('models/Project');
  const { AptitudeAttempt, AptitudeTestAttempt, AptitudeDailyAttempt, AptitudeProgress } = load('models/Aptitude');
  const { ReverseAttempt } = load('models/Reverse');
  const { CHALLENGES } = load('data/codingChallenges');
  const { BUGS } = load('data/debugBugs');
  const { DAILY_GOALS } = load('routes/aptitudeRoutes');
  const guided = O(); const build = O(); const reverse = O();
  await insert(GuidedProject, { _id: guided, level: 'Beginner', title: 'g' });
  await insert(BuildChallenge, { _id: build, type: 'debugging', title: 'b' });
  for (const who of ['bday', 'other']) {
    const user = new mongoose.Types.ObjectId(ids[who]);
    await insert(load('models/DebugProgress'), { user, completed: [{ bugId: BUGS[0].id, correct: true, xp: 10, date: today, completedAt: at }, { bugId: BUGS[1].id, correct: true, xp: 1000, date: shiftDate(today, -1), completedAt: before }] });
    await insert(load('models/ChallengeProgress'), { user, solved: [{ challengeId: CHALLENGES[0].id, language: 'any', solvedAt: at }] });
    await insert(ReverseAttempt, { user, challenge: reverse, kind: 'submit', score: 40, verdict: 'partial', createdAt: before });
    await insert(ReverseAttempt, { user, challenge: reverse, kind: 'submit', score: 100, verdict: 'accepted', createdAt: at });
    await insert(AptitudeAttempt, { user, question: O(), xp: 6, correct: true, createdAt: at });
    await insert(AptitudeTestAttempt, { user, test: O(), xp: 20, status: 'submitted', submittedAt: at });
    await insert(AptitudeDailyAttempt, { user, day: today, xp: 15, answers: [], correctCount: 0, submittedAt: at });
    await insert(AptitudeProgress, { user, bonusXp: 35 + DAILY_GOALS[0].xp, goalsClaimed: [`${today}:${DAILY_GOALS[0].key}`] });
    await insert(BuildSubmission, { user, challenge: build, status: 'passed', xp: 80, reviewedAt: at });
    await insert(Project, { owner: user, guided, status: 'published', publishedAt: at, slug: who, title: who });
    await insert(load('models/Hunt').HuntProgress, { user, finishedAt: at });
  }
  setGithubDataForTests({ pulls: ['bday', 'other'].map((login) => ({ merged_at: at.toISOString(), user: { login, type: 'User' } })), contributors: [] });

  // Everything but GitHub goes through the daily limit.
  const normal = countedXp(10 + CHALLENGES[0].xp + 60 + 6 + 20 + 15 + DAILY_GOALS[0].xp + 80 + 50 + 50) + 60;
  const day = [midnight(today), midnight(shiftDate(today, 1))];
  const plain = (await periodScores(...day)).scores;
  check('the same XP for both that day', plain.get(ids.bday) === normal && plain.get(ids.other) === normal, [normal, [...plain]]);
  check('nothing extra before the birthday starts', (await birthdayXp()).size === 0);

  // ---------- it starts once ----------
  const bday = await User.findById(ids.bday);
  const [a, b] = await Promise.all([birthdayToday(bday), birthdayToday(bday)]);
  check('two requests at once start one', a.day === today && String(a._id) === String(b._id) && await Birthday.countDocuments() === 1);
  check('not for anyone else', await birthdayToday(await User.findById(ids.other)) === null && await birthdayToday({ role: 'admin', dateOfBirth: bday.dateOfBirth }) === null);
  check('every section counts three times', (await birthdayXp()).get(ids.bday) === normal * 2, await birthdayXp());

  // ---------- every total ----------
  const board = (await call('GET', '/leaderboard?sort=xp')).data.rows;
  const row = (rows, key) => rows.find((r) => r.username === key);
  check('main leaderboard', row(board, 'bday').xp === row(board, 'other').xp + normal * 2 && row(board, 'bday').birthdayXp === normal * 2 && row(board, 'other').birthdayXp === 0, board.map((r) => [r.username, r.xp]));
  const { stats } = await syncBadges(ids.bday);
  check('level and badges page', stats.xp === row(board, 'bday').xp && stats.birthdayXp === normal * 2 && stats.birthdays === 1, stats.xp);
  const week = (await call('GET', '/leaderboard/weekly')).data.rows;
  check('weekly board', row(week, 'bday').xp - row(week, 'other').xp === normal * 2, week);
  const race = await birthdayXp({ since: day[0], until: day[1] });
  check('a race that has this day in it', race.get(ids.bday) === normal * 2);
  check('not one that ends as it starts, or starts as it ends', (await birthdayXp({ until: day[0] })).size === 0 && (await birthdayXp({ since: day[1] })).size === 0);

  // ---------- counted for good ----------
  check('not counted for good on the day', await settle(today) === 0);
  await Birthday.updateOne({}, { $set: { 'gift.xp': 45 } });
  check('two days later it is', await settle(shiftDate(today, 2)) === 1 && (await Birthday.findOne().lean()).bonusXp === normal * 2);
  check('and stays, with the gift not tripled', (await birthdayXp()).get(ids.bday) === normal * 2 + 45);
  await Birthday.updateOne({}, { $set: { bonusXp: null } });
  const real = AptitudeAttempt.aggregate;
  AptitudeAttempt.aggregate = () => Promise.reject(new Error('database is away'));
  check('a part that can’t load stops it from being saved short', await settle(shiftDate(today, 2)).then(() => false, () => true) && (await Birthday.findOne().lean()).bonusXp === null);
  AptitudeAttempt.aggregate = real;

  // ---------- once a year ----------
  const soon = shiftDate(today, 30);
  check('a corrected date brings no second one', await birthdayToday({ _id: bday._id, role: 'user', dateOfBirth: `2005-${soon.slice(5)}` }, soon) === null);
  const nextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  check('next year does', (await birthdayToday(bday, nextYear))?.day === nextYear);
  await finish();
});
