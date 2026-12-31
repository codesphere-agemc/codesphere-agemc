// Answers that came in too fast, for admins to check: what is flagged, what isn't,
// the admin's decision, the XP it removes and the morning message.
// Usage (from server/): npm run test:leaderboard
process.env.OPEN_SOURCE_OFFLINE = '1';
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, ids, load } = await start([['/api/fast-answers', 'routes/fastAnswerRoutes'], ['/api/leaderboard', 'routes/leaderboardRoutes'], ['/api/aptitude/tests', 'routes/aptitudeTestRoutes']]);
  const mongoose = require('mongoose');
  const O = (id) => new mongoose.Types.ObjectId(id);
  const { fastAnswers, tellAdmins, forget } = load('utils/fastAnswers');
  const { dateInIndia, shiftDate } = load('utils/progress');
  const { AptitudeQuestion, AptitudeAttempt, AptitudeTest, AptitudeTestAttempt, AptitudeDailyAttempt } = load('models/Aptitude');
  const { ReverseAttempt, ReverseChallenge } = load('models/Reverse');
  const Notification = load('models/Notification');
  const AnswerReview = load('models/AnswerReview');
  const JobRun = load('models/JobRun');
  const insert = (Model, docs) => Model.collection.insertMany(docs);

  const today = dateInIndia();
  const yesterday = shiftDate(today, -1);
  const at = (seconds, day = yesterday) => new Date(new Date(`${day}T12:00:00+05:30`).getTime() + seconds * 1000);
  const person = (key, extra) => add('User', key, { name: `${key} Sen`, username: key, email: `${key}@x.test`, role: 'user', yearOfStudy: '2nd Year', ...extra });
  await add('Admin', 'boss', { name: 'Boss', email: 'boss@x.test', role: 'admin' });

  const questions = Array.from({ length: 60 }, (_, i) => ({ _id: O(), code: `QA-${i}`, options: ['a', 'b'], answer: 0, estimatedSeconds: 60 }));
  await insert(AptitudeQuestion, questions);
  // count answers, `every` seconds apart. Any field can be a function of the position.
  const practice = async (key, count, every, extra = {}, day = yesterday) => insert(AptitudeAttempt, Array.from({ length: count }, (_, i) => {
    const more = Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, typeof v === 'function' ? v(i) : v]));
    const correct = more.correct ?? true;
    return { user: O(ids[key]), question: questions[i]._id, mode: 'practice', seconds: 60, day, createdAt: at(i * every, day), correct, xp: correct ? 10 : 0, ...more };
  }));
  const list = async (options) => (await fastAnswers(options)).items;
  const of = async (key, options) => (await list(options)).find((x) => x.user.id === ids[key]);
  const kinds = async (key) => ((await of(key))?.flags || []).map((f) => f.kind).join();

  // ---------- practice ----------
  await person('bot'); await practice('bot', 12, 4);
  const bot = await of('bot');
  check('answers 4 seconds apart, all right: flagged', bot?.day === yesterday && bot.status === 'waiting' && bot.flags.length === 1 && bot.flags[0].kind === 'quick', bot);
  check('the first answer has no time to go by, so it is left out', bot?.flags[0].answers === 11 && bot.flags[0].took === 44 && bot.flags[0].expected === 660, bot?.flags[0]);
  check('with examples to look at, and never the made-up browser time', bot?.flags[0].samples.length === 8 && bot.flags[0].samples.every((s) => s.took === 4 && /^QA-/.test(s.question)));
  await person('honest'); await practice('honest', 50, 45);
  check('a normal pace: not flagged', await kinds('honest') === '');
  await person('few'); await practice('few', 10, 4);
  check('only 9 fast ones: not flagged', await kinds('few') === '');
  await person('guesser'); await practice('guesser', 50, 2, { correct: (i) => i % 4 === 0 });
  check('clicking anything, mostly wrong: not flagged', await kinds('guesser') === '');
  await person('agent'); await practice('agent', 50, 15);
  check('50 answers, one every 15 seconds: flagged for the pace', await kinds('agent') === 'pace');
  await person('opened'); await practice('opened', 30, 4, { xp: 0 });
  check('solutions opened first (no XP): not flagged', await kinds('opened') === '');
  await person('again'); await practice('again', 20, 60, { correct: false }); await practice('again', 20, 4, { createdAt: (i) => at(5000 + i * 4) });
  check('second tries at the same questions: not flagged', await kinds('again') === '');
  await person('breaks'); await practice('breaks', 15, 11 * 60);
  check('long breaks between answers: not flagged', await kinds('breaks') === '');
  await person('blank'); await insert(AptitudeAttempt, Array.from({ length: 20 }, (_, i) => ({ user: O(ids.blank), question: O(), mode: 'practice', correct: true, xp: 10, createdAt: at(i * 3) })));
  check('deleted questions have no expected time: not flagged', await kinds('blank') === '');
  await person('Midnight'); await insert(AptitudeAttempt, Array.from({ length: 24 }, (_, i) => ({ user: O(ids.Midnight), question: questions[i]._id, mode: 'practice', correct: true, xp: 10, createdAt: new Date(new Date(`${yesterday}T00:00:00+05:30`).getTime() + (i - 12) * 4000) })));
  check('days change at midnight in India', (await list()).filter((x) => x.user.id === ids.Midnight).map((x) => `${x.day}:${x.flags[0].answers}`).join() === `${yesterday}:12,${shiftDate(yesterday, -1)}:11`);

  // ---------- tests, the daily challenge and Reverse Coding ----------
  const test = O();
  await insert(AptitudeTest, [{ _id: test, slug: 't', title: 'Percentages' }]);
  const sat = (key, seconds, extra, right = 10) => insert(AptitudeTestAttempt, [{ user: O(ids[key]), test, number: 1, status: 'submitted', xp: 80, startedAt: at(0), submittedAt: at(seconds), items: questions.slice(0, 12).map((q, i) => ({ question: q._id, selected: i < 10 ? 1 : null, correct: i < right, order: [0, 1] })), ...extra }]);
  await person('tester'); await sat('tester', 60);
  const tested = await of('tester');
  check('a mock test done in a tenth of the time: flagged by name, unanswered questions left out', tested?.flags[0].kind === 'test' && tested.flags[0].title === 'Percentages' && tested.flags[0].answers === 10 && tested.flags[0].took === 60 && tested.flags[0].expected === 600, tested);
  await person('slowTest'); await sat('slowTest', 400);
  await person('retake'); await sat('retake', 60, { number: 2 });
  await person('badTest'); await sat('badTest', 60, {}, 5);
  check('a slower test, a second sitting and a poor score: not flagged', !(await kinds('slowTest')) && !(await kinds('retake')) && !(await kinds('badTest')));
  await person('daily'); await insert(AptitudeDailyAttempt, [{ user: O(ids.daily), day: yesterday, xp: 60, startedAt: at(0), submittedAt: at(20), answers: questions.slice(0, 5).map((q) => ({ question: q._id, selected: 0, correct: true })) }]);
  check('a daily challenge done in 20 seconds: flagged', await kinds('daily') === 'daily');
  const puzzles = Array.from({ length: 5 }, (_, i) => ({ _id: O(), slug: `p${i}`, title: `P${i}`, estMinutes: 20 }));
  await insert(ReverseChallenge, puzzles);
  const solve = (key, every) => insert(ReverseAttempt, puzzles.map((p, i) => ({ user: O(ids[key]), challenge: p._id, kind: 'submit', verdict: 'accepted', score: 50, createdAt: at(i * every) })));
  await person('coder'); await solve('coder', 60);
  await person('slowCoder'); await solve('slowCoder', 600);
  check('Reverse Coding puzzles solved a minute apart: flagged, ten minutes apart: not', await kinds('coder') === 'code' && await kinds('slowCoder') === '');

  // ---------- who can see it ----------
  await person('helper', { staffRoles: ['admin'] }); await practice('helper', 12, 4);
  check('the CodeSphere team is left out', !(await of('helper')));
  check('members and visitors can’t open it', (await call('GET', '/fast-answers', null, 'bot')).status === 403 && (await call('GET', '/fast-answers')).status === 401 && (await call('PUT', `/fast-answers/${ids.bot}/${yesterday}`, { outcome: 'fine' }, 'bot')).status === 403);
  const seen = await call('GET', '/fast-answers?days=7', null, 'boss');
  check('admins can, without emails', seen.status === 200 && seen.data.days === 7 && seen.data.waiting === 7 && !JSON.stringify(seen.data).includes('@x.test'), seen.data.waiting);
  check('a strange number of days falls back to 30', (await call('GET', '/fast-answers?days=9999', null, 'boss')).data.days === 30);

  // ---------- deciding ----------
  const decide = (key, body, who = 'boss', day = yesterday) => call('PUT', `/fast-answers/${ids[key]}/${day}`, body, who);
  check('fine, with a note', (await decide('bot', { outcome: 'fine', note: ' Solved on paper first ' })).status === 200);
  const fine = await of('bot');
  check('it leaves the waiting list, with who decided', fine.status === 'fine' && fine.review.note === 'Solved on paper first' && fine.review.by === 'Boss' && (await fastAnswers()).waiting === 6);
  await decide('bot', { outcome: 'suspicious', note: '' });
  check('the decision can be changed, and stays one', (await of('bot')).status === 'suspicious' && await AnswerReview.countDocuments() === 1);
  await insert(AptitudeAttempt, [{ user: O(ids.bot), question: questions[30]._id, mode: 'practice', correct: true, xp: 10, createdAt: at(48) }]);
  const reopened = await of('bot');
  check('more fast answers that day: it waits again, and the old decision is shown', reopened.status === 'waiting' && reopened.review.outcome === 'suspicious');
  await decide('bot', { outcome: 'fine' });
  check('undo puts it back in the list', (await decide('bot', { outcome: '' })).status === 200 && (await of('bot')).status === 'waiting' && !(await of('bot')).review);
  check('bad requests are refused', (await decide('bot', { outcome: 'ban' })).status === 400 && (await decide('bot', {})).status === 400 && (await decide('bot', { outcome: 'fine' }, 'boss', 'someday')).status === 400 && (await decide('honest', { outcome: 'fine' })).status === 404);
  check('nobody checks their own answers', (await decide('helper', { outcome: 'fine' }, 'helper')).status === 403);

  // ---------- the XP it removes ----------
  const { xpOf, xpGain, periodScores } = load('utils/periodXp');
  const { birthdayXp } = load('utils/birthday');
  const { AptitudeProgress } = load('models/Aptitude');
  const DebugProgress = load('models/DebugProgress');
  const Birthday = load('models/Birthday');
  const { midnight } = load('utils/progress');
  const xp = (key, options) => xpOf(ids[key], options);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // Yesterday: 60 debug XP, and 12 fast answers worth 40 each plus a 10 XP goal. Before that, 20 honest XP.
  const before = shiftDate(yesterday, -1);
  await person('cheat'); await practice('cheat', 12, 4, { xp: 40 });
  await insert(AptitudeAttempt, [{ user: O(ids.cheat), question: questions[40]._id, mode: 'practice', correct: true, xp: 20, createdAt: at(0, before) }]);
  await insert(AptitudeProgress, [{ user: O(ids.cheat), bonusXp: 17, goalsClaimed: [`${yesterday}:answered5`] }]); // 7 of it has no date
  await insert(DebugProgress, [{ user: O(ids.cheat), completed: [{ bugId: 'x', correct: true, xp: 60, date: yesterday, completedAt: at(0) }] }]);
  await insert(Birthday, [{ user: O(ids.cheat), day: yesterday, year: 2026, bonusXp: null, limited: false, wishes: [], gift: { xp: 0 } }]);
  const full = await xp('cheat');
  const birthday = async () => (await birthdayXp({ userIds: [O(ids.cheat)] })).get(ids.cheat) || 0;
  const fullBirthday = await birthday();
  check('while it waits, everything still counts', full.earned === 60 + 490 + 27 && full.sections.debug < 60 && fullBirthday > 500, [full, fullBirthday]);
  check('the page says which section would lose its XP', same((await of('cheat')).sections, ['aptitude']) && same((await of('coder')).sections, ['reverse']));
  const inbox = async (key) => (await Notification.find({ user: ids[key] }).sort({ _id: 1 }).lean());
  await decide('cheat', { outcome: 'fine' });
  check('fine removes nothing, and sends nothing', same(await xp('cheat'), full) && (await inbox('cheat')).length === 0);
  await decide('cheat', { outcome: 'suspicious', note: 'Secret note' });
  const cut = await xp('cheat');
  check('suspicious removes that day’s aptitude XP, goals included, and no other day’s', cut.sections.aptitude === 27, cut);
  check('the other sections of the day then count in full', cut.sections.debug === 60 && cut.xp === 87, cut);
  check('a period agrees', (await periodScores(midnight(yesterday), midnight(today))).scores.get(ids.cheat) === 60);
  check('so does the birthday’s triple XP', await birthday() === 120);
  const board = (await call('GET', '/leaderboard', null, 'boss')).data.rows.find((r) => r.username === 'cheat');
  check('and the leaderboard', board?.xp === 87 + 120 && board.aptitudeXp === 27, board);
  check('the answers keep their own XP', (await AptitudeAttempt.find({ user: ids.cheat, createdAt: { $gte: midnight(yesterday) } }).lean()).every((a) => a.xp === 40));
  const more = await xpGain(ids.cheat, 'aptitude', 10, yesterday);
  const other = await xpGain(ids.cheat, 'debug', 60, yesterday);
  check('another answer that day adds nothing and says so; other sections still add', more.xp === 0 && more.removed === true && other.xp === 60 && !other.removed, [more, other]);
  const cutCard = await of('cheat');
  const removedNote = await inbox('cheat');
  check('the member is told once: which section, which day and how to reach us', removedNote.length === 1 && removedNote[0].title.startsWith('Your Aptitude XP from ') && removedNote[0].title.includes(yesterday.slice(0, 4)) && removedNote[0].link === '/contact', removedNote);
  check('but not who decided, or the note', !/Boss|Secret/.test(JSON.stringify(removedNote)));
  await decide('cheat', { outcome: 'suspicious' });
  check('marking it again doesn’t tell them again', (await inbox('cheat')).length === 1);
  check('the page shows what was removed', cutCard.status === 'suspicious' && same(cutCard.review.removed, ['aptitude']));
  await insert(AptitudeAttempt, [{ user: O(ids.cheat), question: questions[30]._id, mode: 'practice', correct: true, xp: 40, createdAt: at(48) }]);
  check('waiting again after more fast answers: the XP stays removed until someone decides', (await of('cheat')).status === 'waiting' && (await xp('cheat')).xp === 87);
  await AptitudeAttempt.deleteOne({ user: ids.cheat, question: questions[30]._id });
  await Birthday.updateOne({ user: ids.cheat }, { $set: { bonusXp: 120, limited: true } }); // counted for good meanwhile
  await Promise.all([decide('cheat', { outcome: '' }), decide('cheat', { outcome: '' })]); // a double click
  check('undo gives back exactly what was there, the birthday too', same(await xp('cheat'), full) && await birthday() === fullBirthday, await birthday());

  const backNote = await inbox('cheat');
  check('and tells the member once that it’s back', backNote.length === 2 && /^Your Aptitude XP from .* is back$/.test(backNote[1].title), backNote.map((n) => n.title));
  await decide('cheat', { outcome: 'suspicious' }); await decide('cheat', { outcome: 'fine' });
  check('changing it to fine tells them too', (await inbox('cheat')).slice(2).map((n) => / was removed$/.test(n.title)).join() === 'true,false');

  await insert(AptitudeAttempt, [{ user: O(ids.coder), question: questions[0]._id, mode: 'practice', correct: true, xp: 10, createdAt: at(0) }]);
  await decide('coder', { outcome: 'suspicious' });
  const coder = await xp('coder');
  check('the message names Reverse Coding', (await inbox('coder'))[0]?.title.startsWith('Your Reverse Coding XP from '));
  check('Reverse Coding only loses Reverse Coding XP', coder.sections.reverse === 0 && coder.sections.aptitude === 10, coder);
  await insert(ReverseAttempt, [{ user: O(ids.coder), challenge: puzzles[0]._id, kind: 'submit', verdict: 'accepted', score: 50, createdAt: at(0, today) }]);
  check('and solving the same puzzle again doesn’t bring it back', (await xp('coder')).sections.reverse === 0);
  await ReverseAttempt.deleteOne({ user: ids.coder, createdAt: at(0, today) });

  await decide('tester', { outcome: 'suspicious' });
  const attempt = await AptitudeTestAttempt.findOne({ user: ids.tester }).lean();
  const testPage = await call('GET', `/aptitude/tests/attempts/${attempt._id}`, null, 'tester');
  check('the test result says its XP doesn’t count', JSON.stringify(testPage.data).includes('"removed":true'), testPage);
  await decide('tester', { outcome: '' });

  // A suspicious day can always be undone, even when it's old or no longer flagged.
  const old = shiftDate(today, -200);
  await person('oldie'); await practice('oldie', 12, 4, {}, old);
  await decide('oldie', { outcome: 'suspicious' }, 'boss', old);
  check('an old suspicious day stays in the list, with what was flagged', (await of('oldie', { days: 7 }))?.flags[0]?.kind === 'quick' && (await xp('oldie')).xp === 0);
  await AptitudeAttempt.updateMany({ user: ids.oldie }, { $set: { correct: false } });
  check('so does one that would no longer be flagged', (await of('oldie'))?.status === 'suspicious');
  await decide('oldie', { outcome: '' }, 'boss', old);
  check('and both can be undone', (await xp('oldie')).xp === 120 && !(await of('oldie')));
  await decide('cheat', { outcome: 'fine' });

  // ---------- the morning message ----------
  await person('older'); await practice('older', 12, 3, {}, shiftDate(today, -5));
  await Notification.deleteMany({});
  check('not before 9 AM', await tellAdmins(new Date(`${today}T08:50:00+05:30`)) === 0 && await Notification.countDocuments() === 0);
  await decide('coder', { outcome: 'fine' });
  await Notification.deleteMany({});
  await tellAdmins(new Date(`${today}T09:05:00+05:30`));
  await tellAdmins(new Date(`${today}T09:15:00+05:30`));
  const told = await Notification.find().lean();
  check('every admin is told once, about yesterday’s open ones only', told.length === 2 && told.every((n) => n.link === '/admin/fast-answers' && n.title.startsWith('5 members')), told.map((n) => n.title));
  check('members don’t get the admins’ message', told.every((n) => [ids.boss, ids.helper].includes(String(n.user))));
  await JobRun.deleteMany({}); await Notification.deleteMany({});
  await tellAdmins(new Date(`${shiftDate(today, -8)}T10:00:00+05:30`));
  check('nothing to check, no message', await Notification.countDocuments() === 0);

  await decide('bot', { outcome: 'fine' });
  await forget(ids.bot);
  check('deleting an account deletes what was decided about it', await AnswerReview.countDocuments({ user: ids.bot }) === 0);
  await finish();
});
