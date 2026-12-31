// Answers that came in too fast, for admins to check: what is flagged, what isn't,
// the admin's decision and the morning message.
// Usage (from server/): npm run test:leaderboard
process.env.OPEN_SOURCE_OFFLINE = '1';
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, ids, load } = await start([['/api/fast-answers', 'routes/fastAnswerRoutes']]);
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

  const questions = Array.from({ length: 60 }, (_, i) => ({ _id: O(), code: `QA-${i}`, estimatedSeconds: 60 }));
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
  const sat = (key, seconds, extra, right = 10) => insert(AptitudeTestAttempt, [{ user: O(ids[key]), test, number: 1, status: 'submitted', xp: 80, startedAt: at(0), submittedAt: at(seconds), items: questions.slice(0, 12).map((q, i) => ({ question: q._id, selected: i < 10 ? 1 : null, correct: i < right })), ...extra }]);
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
  check('XP is left alone', (await AptitudeAttempt.find({ user: ids.bot }).lean()).every((a) => a.xp === 10));

  // ---------- the morning message ----------
  await person('older'); await practice('older', 12, 3, {}, shiftDate(today, -5));
  check('not before 9 AM', await tellAdmins(new Date(`${today}T08:50:00+05:30`)) === 0 && await Notification.countDocuments() === 0);
  await decide('coder', { outcome: 'fine' });
  await tellAdmins(new Date(`${today}T09:05:00+05:30`));
  await tellAdmins(new Date(`${today}T09:15:00+05:30`));
  const told = await Notification.find().lean();
  check('every admin is told once, about yesterday’s open ones only', told.length === 2 && told.every((n) => n.link === '/admin/fast-answers' && n.title.startsWith('5 members')), told.map((n) => n.title));
  check('members are not told', told.every((n) => [ids.boss, ids.helper].includes(String(n.user))));
  await JobRun.deleteMany({}); await Notification.deleteMany({});
  await tellAdmins(new Date(`${shiftDate(today, -8)}T10:00:00+05:30`));
  check('nothing to check, no message', await Notification.countDocuments() === 0);

  await decide('bot', { outcome: 'fine' });
  await forget(ids.bot);
  check('deleting an account deletes what was decided about it', await AnswerReview.countDocuments({ user: ids.bot }) === 0);
  await finish();
});
