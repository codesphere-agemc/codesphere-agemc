// Alumni: signing up as a past member, an admin confirming it, the page, questions,
// and the "have you graduated?" message. Usage (from server/): npm run test:alumni
process.env.OPEN_SOURCE_OFFLINE = '1';
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, goTo, ids, load } = await start([
    ['/api/auth', 'routes/authRoutes'], ['/api/users', 'routes/userRoutes'], ['/api/alumni', 'routes/alumniRoutes'], ['/api/leaderboard', 'routes/leaderboardRoutes'],
  ]);
  const User = load('models/User');
  const Alumni = load('models/Alumni');
  const AlumniQuestion = load('models/AlumniQuestion');
  const EmailOtp = load('models/EmailOtp');
  const Notification = load('models/Notification');
  const DebugProgress = load('models/DebugProgress');
  const InterviewExperience = load('models/InterviewExperience');
  const { askGraduates, forget } = load('utils/alumni');
  const mongoose = require('mongoose');
  const O = (id) => new mongoose.Types.ObjectId(id);
  goTo('2027-04-20T06:00:00Z');

  await add('Admin', 'boss', { name: 'Boss', email: 'boss@x.test', role: 'admin' });
  const person = (key, extra) => add('User', key, { name: `${key} Sen`, username: key.toLowerCase(), email: `${key}@x.test`.toLowerCase(), role: 'user', yearOfStudy: '4th Year', graduationYear: '2026', department: 'Electrical Engineering', collegeName: 'AGEMC', ...extra });
  const inbox = (key) => Notification.find({ user: ids[key] }).sort({ _id: 1 }).lean();
  const ABOUT = 'Web lead from 2022 to 2024. Mita knows me.';
  const yearOf = async (key) => (await User.findById(ids[key]).lean()).yearOfStudy;

  // ---------- signing up as a past member ----------
  const signUp = async (email, extra) => {
    await EmailOtp.collection.insertOne({ email, verifiedAt: new Date(), expiresAt: new Date(Date.now() + 1e6) });
    return call('POST', '/auth/register', { name: 'Old Hand', email, password: 'longenough', collegeName: 'AGEMC', department: 'Electrical Engineering', dateOfBirth: '2000-03-10', yearOfStudy: 'Graduated', graduationYear: '2023', about: ABOUT, ...extra });
  };
  check('a past year needs "I’ve graduated"', (await signUp('a@x.test', { yearOfStudy: '4th Year' })).status === 400);
  check('and "I’ve graduated" needs a past year', (await signUp('b@x.test', { graduationYear: '2028' })).status === 400 && (await signUp('c@x.test', { graduationYear: 'soon' })).status === 400);
  check('and how they were part of the club', (await signUp('d@x.test', { about: 'hi' })).status === 400 && (await signUp('e@x.test', { about: undefined })).status === 400);
  check('nobody signs up as Alumni', (await signUp('f@x.test', { yearOfStudy: 'Alumni' })).status === 400);
  check('nothing was saved for those', await User.countDocuments({ email: /@x\.test$/, name: 'Old Hand' }) === 0 && await Alumni.countDocuments() === 0);
  let r = await signUp('old@x.test');
  const old = await User.findOne({ email: 'old@x.test' }).lean();
  const oldRow = await Alumni.findOne({ user: old?._id }).lean();
  check('a past member gets an account, waiting for an admin', r.status === 201 && old.yearOfStudy === 'Graduated' && old.graduationYear === '2023' && oldRow.status === 'pending' && oldRow.about === ABOUT, r);
  check('the admins are told', (await inbox('boss')).length === 1 && (await inbox('boss'))[0].link === '/admin/alumni');
  check('students still sign up as before', (await signUp('new@x.test', { yearOfStudy: '1st Year', graduationYear: '2030', about: undefined })).status === 201 && await Alumni.countDocuments() === 1);

  // ---------- current members ----------
  await person('Mita'); await person('Riya', { yearOfStudy: '2nd Year', graduationYear: '2029' }); await person('Asha', { yearOfStudy: '3rd Year', graduationYear: '2028' });
  check('visitors can’t open the page', (await call('GET', '/alumni')).status === 401);
  r = await call('GET', '/alumni', null, 'Mita');
  check('nobody is on it yet, and Mita can ask', r.data.alumni.length === 0 && r.data.me.status === '' && r.data.me.graduationYear === '2026' && r.data.asksLeft === 3, r.data);
  check('admins can look, without a place of their own', (await call('GET', '/alumni', null, 'boss')).data.me === null && (await call('POST', '/alumni/me', { graduationYear: '2020', about: ABOUT }, 'boss')).status === 403);
  check('a future year is refused', (await call('POST', '/alumni/me', { graduationYear: '2028', about: ABOUT }, 'Riya')).status === 400);
  r = await call('POST', '/alumni/me', { graduationYear: '2026', about: ABOUT }, 'Mita');
  check('Mita asks', r.data.me.status === 'pending' && await yearOf('Mita') === '4th Year', r.data);
  await call('POST', '/alumni/me', { graduationYear: '2025', about: `${ABOUT} Really.` }, 'Mita');
  check('correcting it while it waits doesn’t tell the admins twice', (await inbox('boss')).length === 2 && await Alumni.countDocuments({ user: ids.Mita }) === 1);
  check('still not on the page', (await call('GET', '/alumni', null, 'Riya')).data.alumni.length === 0);
  check('and can’t fill in details yet', (await call('PUT', '/alumni/me', { company: 'TCS' }, 'Mita')).status === 403);

  // ---------- the admin ----------
  check('members can’t see or decide requests', (await call('GET', '/alumni/admin', null, 'Mita')).status === 403 && (await call('PATCH', `/alumni/admin/${oldRow._id}`, { status: 'confirmed', edits: 1 }, 'Mita')).status === 403);
  r = await call('GET', '/alumni/admin', null, 'boss');
  const mitaRow = r.data.requests.find((x) => x.user.name === 'Mita Sen');
  check('the admin sees who is asking and why', r.data.waiting === 2 && r.data.requests[0].user.email === 'old@x.test' && mitaRow.about.endsWith('Really.') && mitaRow.graduationYear === '2025', r.data);
  const decide = (id, body, who = 'boss') => call('PATCH', `/alumni/admin/${id}`, body, who);
  check('an out-of-date screen can’t decide', (await decide(mitaRow.id, { status: 'confirmed', edits: mitaRow.edits - 1 })).status === 409);
  check('declining needs a reason', (await decide(mitaRow.id, { status: 'declined', edits: mitaRow.edits })).status === 400);
  await decide(mitaRow.id, { status: 'declined', reason: 'Which team were you in?', edits: mitaRow.edits });
  r = await call('GET', '/alumni', null, 'Mita');
  check('she sees why, and stays as she was', r.data.me.status === 'declined' && r.data.me.reason === 'Which team were you in?' && await yearOf('Mita') === '4th Year' && (await inbox('Mita'))[0].body.startsWith('Which team'), r.data.me);
  await call('POST', '/alumni/me', { graduationYear: '2026', about: ABOUT }, 'Mita');
  check('she can ask again, and the admins hear about it', (await inbox('boss')).length === 3);
  const again = (await call('GET', '/alumni/admin', null, 'boss')).data.requests.find((x) => x.user.name === 'Mita Sen');
  const both = await Promise.all([decide(again.id, { status: 'confirmed', edits: again.edits }), decide(again.id, { status: 'confirmed', edits: again.edits })]);
  check('confirmed once, even with a double click', both.map((x) => x.status).sort().join() === '200,409' && (await inbox('Mita')).length === 2);
  check('now she is Alumni', await yearOf('Mita') === 'Alumni');

  // ---------- leaderboards ----------
  const xp = (key) => DebugProgress.collection.insertOne({ user: O(ids[key]), completed: [{ bugId: 'x', correct: true, xp: 30, date: '2027-04-19', completedAt: new Date('2027-04-19T06:00:00Z') }] });
  await xp('Mita'); await xp('Riya');
  const names = (x) => x.data.rows.map((row) => row.username).join();
  check('alumni leave the student leaderboards', names(await call('GET', '/leaderboard', null, 'Riya')) === 'riya' && names(await call('GET', '/leaderboard/weekly', null, 'Riya')) === 'riya' && names(await call('GET', '/leaderboard/season', null, 'Riya')) === 'riya');
  check('and keep their points', (await DebugProgress.findOne({ user: ids.Mita }).lean()).completed.length === 1);

  // ---------- profile ----------
  const save = (body, who) => call('PATCH', '/users/profile', body, who);
  check('students can’t make themselves alumni', (await save({ yearOfStudy: 'Alumni' }, 'Riya')).status === 400 && (await save({ yearOfStudy: 'Graduated' }, 'Riya')).status === 400);
  check('alumni can’t change it back themselves', (await save({ yearOfStudy: '2nd Year' }, 'Mita')).status === 403 && (await save({ graduationYear: '2030' }, 'Mita')).status === 403);
  r = await save({ bio: 'Hello', yearOfStudy: 'Alumni', graduationYear: '2026' }, 'Mita');
  check('but can save the rest of the form', r.status === 200 && r.data.user.bio === 'Hello' && r.data.user.yearOfStudy === 'Alumni', r);

  // ---------- the page ----------
  const details = { company: ' TCS ', role: 'Developer', city: 'Kolkata', advice: 'Practise every day.', open: true };
  check('no contact details in what they write', (await call('PUT', '/alumni/me', { ...details, advice: 'Mail me at m@x.com' }, 'Mita')).status === 400 && (await call('PUT', '/alumni/me', { ...details, role: 'Call 98765 43210' }, 'Mita')).status === 400);
  check('or too much of it', (await call('PUT', '/alumni/me', { ...details, advice: 'x'.repeat(281) }, 'Mita')).status === 400);
  await call('PUT', '/alumni/me', details, 'Mita');
  const told = { author: O(ids.Mita), company: 'TCS', companyKey: 'tcs', role: 'Developer', status: 'published', anonymous: false, publishedAt: new Date(), helpful: [], rounds: [] };
  await InterviewExperience.collection.insertMany([told, { ...told, company: 'HiddenCo', anonymous: true }, { ...told, company: 'PendingCo', status: 'pending' }]);
  r = await call('GET', '/alumni', null, 'Riya');
  const card = r.data.alumni[0];
  check('students see where she works and her interviews', r.data.alumni.length === 1 && card.company === 'TCS' && card.city === 'Kolkata' && card.open && card.graduationYear === '2026' && card.interviews.map((x) => x.company).join() === 'TCS', card);
  check('never her email, what she told the admin, or a hidden or unapproved interview', !/x\.test|Web lead|HiddenCo|PendingCo/.test(JSON.stringify(r.data)));

  // ---------- questions ----------
  const ask = (to, text, who) => call('POST', `/alumni/${ids[to]}/questions`, { text }, who);
  check('questions need some words, and no contact details', (await ask('Mita', 'hi', 'Riya')).status === 400 && (await ask('Mita', 'Reply to r@x.com please, thanks', 'Riya')).status === 400);
  check('only to alumni, and not to yourself', (await ask('Asha', 'How did you prepare?', 'Riya')).status === 404 && (await ask('Mita', 'How did I prepare?', 'Mita')).status === 400);
  r = await ask('Mita', 'How did you prepare for TCS?', 'Riya');
  check('Riya asks', r.status === 201 && r.data.asksLeft === 2 && (await inbox('Mita')).at(-1).title === 'Riya Sen asked you a question', r);
  check('one waiting question to each person', (await ask('Mita', 'And what about aptitude?', 'Riya')).status === 409);
  let mine = (await call('GET', '/alumni/questions', null, 'Mita')).data.received;
  check('Mita sees it with the name', mine.length === 1 && mine[0].from.name === 'Riya Sen' && mine[0].status === 'waiting');
  const answer = (id, body, who = 'Mita') => call('PUT', `/alumni/questions/${id}`, body, who);
  check('nobody else can answer it', (await answer(mine[0].id, { answer: 'Practise.' }, 'Asha')).status === 403);
  await answer(mine[0].id, { answer: 'Practise.' });
  check('Riya gets the answer', (await call('GET', '/alumni/questions', null, 'Riya')).data.asked[0].answer === 'Practise.' && (await inbox('Riya')).length === 1);
  check('it stays private unless Mita shares it', (await call('GET', '/alumni', null, 'Asha')).data.alumni[0].answers.length === 0);
  await answer(mine[0].id, { answer: 'Practise a lot.', public: true });
  r = await call('GET', '/alumni', null, 'Asha');
  check('shared: on the page, without Riya’s name, and she isn’t told again', r.data.alumni[0].answers[0].answer === 'Practise a lot.' && !/riya/i.test(JSON.stringify(r.data)) && (await inbox('Riya')).length === 1, r.data);
  await ask('Mita', 'Second question for you?', 'Riya');
  mine = (await call('GET', '/alumni/questions', null, 'Mita')).data.received;
  await call('POST', `/alumni/questions/${mine[0].id}/decline`, {}, 'Mita');
  check('she can pass, and Riya is told', (await call('GET', '/alumni/questions', null, 'Mita')).data.received.length === 1 && (await inbox('Riya')).at(-1).title.includes('can’t answer'));
  await ask('Mita', 'Third question for you?', 'Riya');
  const third = (await call('GET', '/alumni/questions', null, 'Riya')).data.asked[0];
  check('others can’t remove it', (await call('DELETE', `/alumni/questions/${third.id}`, null, 'Asha')).status === 404);
  await call('DELETE', `/alumni/questions/${third.id}`, null, 'Riya');
  check('Riya can take one back, but it still counts: 3 a week', (await call('GET', '/alumni/questions', null, 'Riya')).data.asked.length === 2 && (await ask('Mita', 'Fourth question for you?', 'Riya')).status === 429);
  goTo('2027-04-28T06:00:00Z');
  check('and a week later she can ask again', (await ask('Mita', 'Fourth question for you?', 'Riya')).status === 201);
  await call('PUT', '/alumni/me', { ...details, open: false }, 'Mita');
  check('closed to questions', (await ask('Mita', 'Are you there at all?', 'Asha')).status === 409);
  const shared = await AlumniQuestion.findOne({ public: true }).lean();
  await call('DELETE', `/alumni/questions/${shared._id}`, null, 'boss');
  check('an admin can remove a shared answer', (await call('GET', '/alumni', null, 'Asha')).data.alumni[0].answers.length === 0);

  // ---------- taking it back ----------
  const confirmed = (await call('GET', '/alumni/admin?status=confirmed', null, 'boss')).data.requests[0];
  await decide(confirmed.id, { status: 'declined', reason: 'Not a past member.', edits: confirmed.edits });
  check('taken off the page: back to her year, and told why', await yearOf('Mita') === '4th Year' && (await call('GET', '/alumni', null, 'Asha')).data.alumni.length === 0 && (await inbox('Mita')).at(-1).body.startsWith('Not a past member.'));
  await add('User', 'Helper', { name: 'Helper', username: 'helper', email: 'h@x.test', role: 'user', yearOfStudy: '4th Year', graduationYear: '2026', department: 'Electrical Engineering', staffRoles: ['admin'] });
  await call('POST', '/alumni/me', { graduationYear: '2026', about: ABOUT }, 'Helper');
  const own = await Alumni.findOne({ user: ids.Helper }).lean();
  check('nobody confirms themselves', (await decide(own._id, { status: 'confirmed', edits: own.edits }, 'Helper')).status === 403);
  await call('DELETE', '/alumni/me', null, 'Helper');
  check('a request can be taken back', await Alumni.countDocuments({ user: ids.Helper }) === 0);

  // ---------- "have you graduated?" ----------
  await person('Late'); await person('Now', { graduationYear: '2027' }); await person('Blank', { graduationYear: '' });
  await Notification.deleteMany({});
  const asked = async () => (await Notification.find({ title: 'Have you graduated?' }).lean()).map((n) => Object.keys(ids).find((k) => ids[k] === String(n.user))).sort().join();
  check('not at night', await askGraduates(new Date('2027-05-01T02:00:00Z')) === 0);
  await askGraduates(new Date('2027-05-01T06:00:00Z'));
  await askGraduates(new Date('2027-05-01T07:00:00Z'));
  check('only members whose year has passed, and who never asked to join', await asked() === 'Helper,Late', await asked());
  await askGraduates(new Date('2027-06-30T06:00:00Z'));
  check('once each', await asked() === 'Helper,Late');
  await askGraduates(new Date('2027-07-01T06:00:00Z'));
  check('this year’s batch from 1 July', await asked() === 'Helper,Late,Now');
  check('nobody is moved by it', await yearOf('Late') === '4th Year' && await Alumni.countDocuments({ user: ids.Late }) === 0);

  await Promise.all([forget(ids.Riya), forget(ids.Mita)]);
  check('a deleted account takes its place and questions with it', await AlumniQuestion.countDocuments() === 0 && await Alumni.countDocuments({ user: ids.Mita }) === 0);
  await finish();
});
