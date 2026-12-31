// The alumni page. A member who has graduated asks to join, saying how they were part
// of the club, and an admin confirms or declines it. Only then is their year "Alumni"
// (User.yearOfStudy), which is what labels them across the site and takes them off
// the student leaderboards (utils/teamMembers.js). Points and badges stay.
//
// Alumni who are open to questions get them through the site. No email address or
// phone number is shown, or allowed in what people write.
const Alumni = require('../models/Alumni');
const AlumniQuestion = require('../models/AlumniQuestion');
const InterviewExperience = require('../models/InterviewExperience');
const JobRun = require('../models/JobRun');
const User = require('../models/User');
const { isAdmin } = require('../middleware/authMiddleware');
const { adminIds } = require('./accounts');
const { notify } = require('./notify');
const { dateInIndia } = require('./progress');
const { hasContact, NO_CONTACT } = require('./teammates');

const GRADUATED = 'Graduated'; // signed up as a past member, not confirmed yet
const ALUMNI = 'Alumni'; // confirmed by an admin
const STUDENT_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
const OLDEST = 60; // years ago
const LIMITS = { about: 300, company: 80, role: 80, city: 60, advice: 280, question: 500, answer: 2000, reason: 300 };
const QUESTIONS_A_WEEK = 3;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const SHOWN_ANSWERS = 5; // on each alum's card

const now = () => new Date(Date.now());
const line = (value) => (typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : '');
const text = (value) => (typeof value === 'string' ? value.normalize('NFC').replace(/\r\n?/g, '\n').trim() : '');
const refuse = (message, status = 400) => ({ status, message });
const PERSON = 'name username profileImage yearOfStudy department graduationYear';
const person = (u) => ({ id: String(u._id), name: u.name, username: u.username || '', avatarUrl: u.profileImage?.url || '', year: u.yearOfStudy || '' });

// ---------- becoming alumni ----------

/** Checks a request: { data } or { status, message }. */
function readRequest({ graduationYear, about }) {
  const thisYear = Number(dateInIndia(now()).slice(0, 4));
  const year = String(graduationYear ?? '');
  if (!/^\d{4}$/.test(year) || Number(year) > thisYear || Number(year) < thisYear - OLDEST) return refuse('Choose the year you graduated.');
  const how = text(about);
  if (how.length < 10) return refuse('Say how you were part of the club: your role, the years you were active, or a member who knows you.');
  if (how.length > LIMITS.about) return refuse(`Keep it under ${LIMITS.about} characters.`);
  return { data: { graduationYear: year, about: how } };
}

/** Sends a request, or a corrected one, to the admins. */
async function request(body, user) {
  const { data, ...problem } = readRequest(body);
  if (!data) return problem;
  if (await Alumni.exists({ user: user._id, status: 'confirmed' })) return refuse('You’re already on the alumni page.', 409);
  let before;
  try {
    before = await Alumni.findOneAndUpdate( // the old one
      { user: user._id, status: { $ne: 'confirmed' } },
      { $set: { ...data, status: 'pending', reason: '', askedAt: now() }, $inc: { edits: 1 } },
      { upsert: true },
    ).lean();
  } catch (error) {
    if (error.code !== 11000) throw error; // confirmed, or sent twice, in the same moment
    return refuse('It changed just now. Reload the page.', 409);
  }
  if (before?.status !== 'pending') {
    await notify(await adminIds(), { type: 'alumni', title: `${user.name} asked to join as alumni`, body: `Graduated in ${data.graduationYear}. ${data.about}`.slice(0, 380), link: '/admin/alumni' });
  }
  return { me: await mine(user) };
}

async function withdraw(user) {
  await Alumni.deleteOne({ user: user._id, status: { $ne: 'confirmed' } });
  return { me: await mine(user) };
}

/** Where a member stands, or null for admin accounts. */
async function mine(user) {
  if (user.role !== 'user') return null;
  const row = await Alumni.findOne({ user: user._id }).lean();
  if (!row) return { status: '', graduationYear: user.graduationYear || '' };
  const { status, graduationYear, about, reason, company, role, city, advice, open } = row;
  return { status, graduationYear, about, reason, ...(status === 'confirmed' ? { company, role, city, advice, open } : {}) };
}

/** An alum's own details on the page. */
async function setDetails(body, user) {
  const data = { company: line(body.company), role: line(body.role), city: line(body.city), advice: line(body.advice), open: body.open === true };
  for (const key of ['company', 'role', 'city', 'advice']) {
    if (data[key].length > LIMITS[key]) return refuse(`Keep it under ${LIMITS[key]} characters.`);
    if (hasContact(data[key])) return refuse('Leave out phone numbers and email addresses.');
  }
  const { matchedCount } = await Alumni.updateOne({ user: user._id, status: 'confirmed' }, { $set: data });
  return matchedCount ? { me: await mine(user) } : refuse('An admin has to confirm you first.', 403);
}

// ---------- the page ----------

async function list(user) {
  const rows = await Alumni.find({ status: 'confirmed' }).populate('user', PERSON).lean();
  const alumni = rows.filter((r) => r.user?.name);
  const ids = alumni.map((r) => r.user._id);
  const [interviews, answers, me, asked] = await Promise.all([
    // Never the ones whose writer hid their name.
    InterviewExperience.find({ author: { $in: ids }, status: 'published', anonymous: false }).select('author company role').sort({ publishedAt: -1 }).lean(),
    AlumniQuestion.find({ alum: { $in: ids }, status: 'answered', public: true }).select('alum text answer').sort({ answeredAt: -1 }).lean(),
    mine(user),
    user.role === 'user' ? AlumniQuestion.countDocuments({ asker: user._id, askedAt: { $gt: new Date(now() - WEEK) } }) : 0,
  ]);
  const by = (list, key, id) => list.filter((x) => String(x[key]) === String(id));
  return {
    me,
    asksLeft: Math.max(0, QUESTIONS_A_WEEK - asked),
    alumni: alumni
      .map((r) => ({
        ...person(r.user),
        department: r.user.department || '',
        graduationYear: r.graduationYear,
        company: r.company,
        role: r.role,
        city: r.city,
        advice: r.advice,
        open: r.open,
        interviews: by(interviews, 'author', r.user._id).map((x) => ({ id: String(x._id), company: x.company, role: x.role })),
        answers: by(answers, 'alum', r.user._id).slice(0, SHOWN_ANSWERS).map((x) => ({ id: String(x._id), question: x.text, answer: x.answer })),
      }))
      .sort((a, b) => b.graduationYear.localeCompare(a.graduationYear) || a.name.localeCompare(b.name)),
  };
}

// ---------- questions ----------

const gone = refuse('This question is no longer there.', 404);

async function ask(alumId, body, user) {
  const alum = await Alumni.findOne({ user: alumId, status: 'confirmed' }).lean();
  if (!alum) return refuse('This person isn’t on the alumni page any more.', 404);
  if (String(alumId) === String(user._id)) return refuse('You can’t ask yourself a question.');
  if (!alum.open) return refuse('They aren’t taking questions right now.', 409);
  const question = text(body.text);
  if (question.length < 10) return refuse('Write a little more, so they can give a useful answer.');
  if (question.length > LIMITS.question) return refuse(`Keep it under ${LIMITS.question} characters.`);
  if (hasContact(question)) return refuse(NO_CONTACT);
  const [asked, waiting] = await Promise.all([
    AlumniQuestion.countDocuments({ asker: user._id, askedAt: { $gt: new Date(now() - WEEK) } }),
    AlumniQuestion.exists({ asker: user._id, alum: alumId, status: 'waiting' }),
  ]);
  if (waiting) return refuse('You already have a question waiting for them.', 409);
  if (asked >= QUESTIONS_A_WEEK) return refuse(`You can ask ${QUESTIONS_A_WEEK} questions a week. Try again in a few days.`, 429);
  await AlumniQuestion.create({ alum: alumId, asker: user._id, text: question, askedAt: now() });
  await notify(alumId, { type: 'alumni', title: `${user.name} asked you a question`, body: question.slice(0, 380), link: '/alumni?tab=questions' });
  return { status: 201, asksLeft: QUESTIONS_A_WEEK - asked - 1 };
}

/** The questions a member asked, and the ones they were asked. */
async function questions(user) {
  const show = (x, who) => ({ id: String(x._id), text: x.text, answer: x.answer, status: x.status, public: x.public, askedAt: x.askedAt, answeredAt: x.answeredAt, ...who });
  const [asked, received] = await Promise.all([
    AlumniQuestion.find({ asker: user._id, status: { $ne: 'removed' } }).sort({ askedAt: -1 }).limit(100).populate('alum', PERSON).lean(),
    AlumniQuestion.find({ alum: user._id, status: { $nin: ['removed', 'declined'] } }).sort({ askedAt: -1 }).limit(200).populate('asker', PERSON).lean(),
  ]);
  return {
    asked: asked.filter((x) => x.alum).map((x) => show(x, { to: person(x.alum) })),
    received: received.filter((x) => x.asker).map((x) => show(x, { from: person(x.asker) })),
  };
}

/** Answers a question, or changes the answer or who can see it. */
async function answer(id, body, user) {
  const reply = text(body.answer);
  if (!reply) return refuse('Write an answer first.');
  if (reply.length > LIMITS.answer) return refuse(`Keep it under ${LIMITS.answer} characters.`);
  if (hasContact(reply)) return refuse('Leave out phone numbers and email addresses.');
  if (!await Alumni.exists({ user: user._id, status: 'confirmed' })) return refuse('An admin has to confirm you first.', 403);
  const before = await AlumniQuestion.findOneAndUpdate( // the old one
    { _id: id, alum: user._id, status: { $in: ['waiting', 'answered'] } },
    { $set: { answer: reply, public: body.public === true, status: 'answered', answeredAt: now() } },
  ).lean();
  if (!before) return gone;
  if (before.status === 'waiting') {
    await notify(before.asker, { type: 'alumni', title: `${user.name} answered your question`, body: reply.slice(0, 380), link: '/alumni?tab=questions' });
  }
  return questions(user);
}

async function decline(id, user) {
  const row = await AlumniQuestion.findOneAndUpdate({ _id: id, alum: user._id, status: 'waiting' }, { $set: { status: 'declined' } }).lean();
  if (!row) return gone;
  await notify(row.asker, { type: 'alumni', title: `${user.name} can’t answer your question`, body: 'Try asking someone else on the alumni page.', link: '/alumni' });
  return questions(user);
}

/** Taken back by whoever asked it, or removed by an admin. Its answer goes too. */
async function removeQuestion(id, user) {
  const { matchedCount } = await AlumniQuestion.updateOne(
    { _id: id, status: { $ne: 'removed' }, ...(isAdmin(user) ? {} : { asker: user._id }) },
    { $set: { status: 'removed', text: '', answer: '', public: false } },
  );
  return matchedCount ? { removed: true } : gone;
}

// ---------- admins ----------

async function adminList(status) {
  const wanted = ['pending', 'confirmed', 'declined'].includes(status) ? status : 'pending';
  const [rows, waiting] = await Promise.all([
    Alumni.find({ status: wanted }).sort(wanted === 'pending' ? { askedAt: 1 } : { decidedAt: -1 }).limit(300).populate('user', `${PERSON} email collegeName createdAt`).lean(),
    Alumni.countDocuments({ status: 'pending' }),
  ]);
  return {
    waiting,
    requests: rows.filter((r) => r.user).map((r) => ({
      id: String(r._id),
      user: { ...person(r.user), email: r.user.email, department: r.user.department || '', college: r.user.collegeName || '', joinedAt: r.user.createdAt },
      status: r.status,
      graduationYear: r.graduationYear,
      about: r.about,
      reason: r.reason,
      edits: r.edits,
      askedAt: r.askedAt,
      decidedBy: r.decidedByName,
      decidedAt: r.decidedAt,
    })),
  };
}

/** Confirms or declines a request. Declining a confirmed one takes them off the page. */
async function decide(id, body, admin) {
  const confirm = body.status === 'confirmed';
  if (!confirm && body.status !== 'declined') return refuse('Choose confirm or decline.');
  const reason = line(body.reason);
  if (!confirm && !reason) return refuse('Say why, so they can correct it and ask again.');
  if (reason.length > LIMITS.reason) return refuse(`Keep it under ${LIMITS.reason} characters.`);
  const row = await Alumni.findById(id).lean();
  const member = row && await User.findById(row.user).select('yearOfStudy').lean();
  if (!member) return refuse('This request is no longer there.', 404);
  if (String(row.user) === String(admin._id)) return refuse('Another admin has to decide on your own request.', 403);
  const before = await Alumni.findOneAndUpdate( // the old one
    { _id: id, edits: Number(body.edits), status: confirm ? 'pending' : { $in: ['pending', 'confirmed'] } },
    { $set: {
      status: body.status, reason: confirm ? '' : reason, decidedBy: admin._id, decidedByName: admin.name || '', decidedAt: now(),
      ...(confirm ? { yearBefore: member.yearOfStudy === ALUMNI ? GRADUATED : member.yearOfStudy } : { open: false }),
    } },
  ).lean();
  if (!before) return refuse('This one has changed since you opened it. Read it again first.', 409);
  if (confirm) {
    await User.updateOne({ _id: row.user }, { $set: { yearOfStudy: ALUMNI, graduationYear: before.graduationYear } });
    await notify(row.user, { type: 'alumni', title: 'You’re on the alumni page', body: 'Add where you work now, and choose whether students can ask you questions.', link: '/alumni' });
  } else {
    if (before.status === 'confirmed') await User.updateOne({ _id: row.user, yearOfStudy: ALUMNI }, { $set: { yearOfStudy: before.yearBefore || GRADUATED } });
    await notify(row.user, {
      type: 'alumni',
      title: before.status === 'confirmed' ? 'You were taken off the alumni page' : 'Your alumni request wasn’t confirmed',
      body: `${reason} You can correct your details and ask again.`.slice(0, 390),
      link: '/alumni',
    });
  }
  return adminList(before.status);
}

// ---------- "have you graduated?" ----------

const JOB = 'graduation-check';
const FROM_HOUR = 10; // India time
const LAST_HOUR = 21;
const CHECK_MS = 60 * 60 * 1000;
const hourInIndia = (date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(date)) % 24;

/** Asks members whose graduation year has passed (from 1 July of it), once each. Nobody is moved by it. */
async function askGraduates(at = now()) {
  const today = dateInIndia(at);
  const hour = hourInIndia(at);
  if (hour < FROM_HOUR || hour > LAST_HOUR) return 0;
  // Claim today's run first, so a restart or a second server never sends it twice.
  const claimed = await JobRun.findOneAndUpdate({ _id: JOB, lastDate: { $ne: today } }, { $set: { lastDate: today, lastRunAt: at } }, { upsert: true, returnDocument: 'after' })
    .catch((error) => (error.code === 11000 ? null : Promise.reject(error)));
  if (!claimed) return 0;
  const [year, month] = today.split('-').map(Number);
  const [done, members] = await Promise.all([
    Alumni.distinct('user'),
    User.find({ role: 'user', yearOfStudy: { $in: STUDENT_YEARS }, graduationYear: { $gte: '1900', $lte: String(month >= 7 ? year : year - 1) }, graduationAskedAt: null }).select('_id').lean(),
  ]);
  const asked = new Set(done.map(String));
  const ids = members.map((u) => String(u._id)).filter((id) => !asked.has(id));
  if (!ids.length) return 0;
  await User.updateMany({ _id: { $in: ids } }, { $set: { graduationAskedAt: at } });
  await notify(ids, { type: 'alumni', title: 'Have you graduated?', body: 'Join the alumni page and help the students after you. Still studying? Then update the graduation year in your profile.', link: '/alumni' });
  return ids.length;
}

function startGraduationCheck() {
  if (process.env.GRADUATION_CHECK === 'off' || !(process.env.RENDER || process.env.NODE_ENV === 'production')) return;
  const run = () => askGraduates().catch((error) => console.error('Graduation check error:', error.message));
  setTimeout(run, 90 * 1000).unref();
  setInterval(run, CHECK_MS).unref();
}

/** A deleted account takes its place on the page, and its questions, with it. */
const forget = (userId) => Promise.all([
  Alumni.deleteOne({ user: userId }),
  AlumniQuestion.deleteMany({ $or: [{ alum: userId }, { asker: userId }] }),
]);

module.exports = {
  GRADUATED, ALUMNI, readRequest, request, withdraw, setDetails, list, ask, questions, answer, decline, removeQuestion,
  adminList, decide, askGraduates, startGraduationCheck, forget,
};
