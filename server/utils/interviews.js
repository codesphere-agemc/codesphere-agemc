// Interview experiences: any member writes one, an admin approves it, and every
// signed-in member can read it. A writer can hide their name from readers;
// admins still see it. Changing a published one sends it for approval again.
const InterviewExperience = require('../models/InterviewExperience');
const { isAdmin } = require('../middleware/authMiddleware');
const { adminIds } = require('./accounts');
const { notify } = require('./notify');

const PAGE = 20;
const MAX_WAITING = 3; // waiting for approval, per member
const MAX_ROUNDS = 8;
const LIMITS = { company: 80, role: 80, round: 60, about: 3000, questions: 6000, tips: 3000, note: 500 };
const KINDS = ['placement', 'internship'];
const RESULTS = ['selected', 'not-selected', 'waiting'];

const line = (value) => (typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : '');
const text = (value) => (typeof value === 'string' ? value.normalize('NFC').replace(/\r\n?/g, '\n').trim() : '');
const keyOf = (company) => line(company).toLowerCase();
const bad = (message) => ({ status: 400, message });

function read(body, now = new Date()) {
  const thisYear = now.getFullYear();
  const company = line(body.company);
  const role = line(body.role);
  const year = Number(body.year);
  const questions = text(body.questions);
  const tips = text(body.tips);
  const rounds = (Array.isArray(body.rounds) ? body.rounds : []).slice(0, MAX_ROUNDS + 1)
    .map((r) => ({ name: line(r?.name), about: text(r?.about) })).filter((r) => r.name || r.about);
  if (company.length < 2 || company.length > LIMITS.company) return bad('Enter the company’s name.');
  if (role.length < 2 || role.length > LIMITS.role) return bad('Enter the role you interviewed for.');
  if (!KINDS.includes(body.kind)) return bad('Choose placement or internship.');
  if (!RESULTS.includes(body.result)) return bad('Choose how it went.');
  if (!Number.isInteger(year) || year < 2000 || year > thisYear + 1) return bad('Enter the year of the interview.');
  if (!rounds.length) return bad('Describe at least one round.');
  if (rounds.length > MAX_ROUNDS) return bad(`Add up to ${MAX_ROUNDS} rounds.`);
  if (rounds.some((r) => !r.name || !r.about)) return bad('Give every round a name and say what happened in it.');
  if (rounds.some((r) => r.name.length > LIMITS.round || r.about.length > LIMITS.about)) return bad(`Keep each round under ${LIMITS.about} characters.`);
  if (questions.length > LIMITS.questions || tips.length > LIMITS.tips) return bad('That’s too long. Shorten the questions or tips.');
  return { data: { company, companyKey: keyOf(company), role, year, kind: body.kind, result: body.result, rounds, questions, tips, anonymous: body.anonymous === true } };
}

const isMine = (x, user) => String(x.author?._id || x.author) === String(user._id);
const writer = (u) => (u?.name ? { name: u.name, username: u.username || '' } : { name: 'A former member', username: '' });

const card = (x, user) => ({
  id: String(x._id),
  company: x.company,
  role: x.role,
  kind: x.kind,
  year: x.year,
  result: x.result,
  rounds: x.rounds.length,
  publishedAt: x.publishedAt,
  helpful: x.helpful.length,
  author: x.anonymous ? null : writer(x.author),
  mine: isMine(x, user),
});

const full = (x, user) => ({
  ...card(x, user),
  rounds: x.rounds.map(({ name, about }) => ({ name, about })),
  questions: x.questions,
  tips: x.tips,
  markedHelpful: x.helpful.some((id) => String(id) === String(user._id)),
  ...(isMine(x, user) ? { status: x.status, note: x.note, anonymous: x.anonymous } : {}),
});

async function list({ company, kind, page }, user) {
  const only = { status: 'published' };
  const filter = { ...only };
  if (typeof company === 'string' && company) filter.companyKey = keyOf(company);
  if (KINDS.includes(kind)) filter.kind = kind;
  const at = Math.max(1, Math.floor(Number(page)) || 1);
  const [rows, total, companies] = await Promise.all([
    InterviewExperience.find(filter).sort({ publishedAt: -1, _id: -1 }).skip((at - 1) * PAGE).limit(PAGE).populate('author', 'name username').lean(),
    InterviewExperience.countDocuments(filter),
    InterviewExperience.aggregate([
      { $match: only },
      { $sort: { publishedAt: -1 } },
      { $group: { _id: '$companyKey', name: { $first: '$company' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
  ]);
  return { experiences: rows.map((x) => card(x, user)), total, pages: Math.max(1, Math.ceil(total / PAGE)), companies: companies.map((c) => ({ key: c._id, name: c.name, count: c.count })) };
}

async function mine(user) {
  const rows = await InterviewExperience.find({ author: user._id }).sort({ createdAt: -1 }).lean();
  return { experiences: rows.map((x) => ({ ...card(x, user), status: x.status, note: x.note })) };
}

const missing = { status: 404, message: 'This interview experience could not be found.' };

async function one(id, user) {
  const x = await InterviewExperience.findById(id).populate('author', 'name username').lean();
  if (!x || (x.status !== 'published' && !isMine(x, user))) return missing;
  return { experience: full(x, user) };
}

async function tellAdmins(x) {
  await notify(await adminIds(), { type: 'interview', title: `Interview experience to review: ${x.company}`, body: x.role, link: '/admin/interviews' });
}

async function create(body, user) {
  const { data, ...problem } = read(body);
  if (!data) return problem;
  const waiting = await InterviewExperience.countDocuments({ author: user._id, status: { $ne: 'published' } });
  if (waiting >= MAX_WAITING) return { status: 409, message: `You already have ${MAX_WAITING} waiting for approval. Wait for those first.` };
  const x = await InterviewExperience.create({ ...data, author: user._id });
  await tellAdmins(x);
  return { status: 201, id: String(x._id) };
}

async function change(id, body, user) {
  const { data, ...problem } = read(body);
  if (!data) return problem;
  const before = await InterviewExperience.findOneAndUpdate(
    { _id: id, author: user._id },
    { $set: { ...data, status: 'pending', note: '', publishedAt: null }, $inc: { edits: 1 } },
  ).lean();
  if (!before) return missing;
  if (before.status !== 'pending') await tellAdmins(data);
  return { id };
}

async function remove(id, user) {
  const { deletedCount } = await InterviewExperience.deleteOne({ _id: id, ...(isAdmin(user) ? {} : { author: user._id }) });
  return deletedCount ? { removed: true } : missing;
}

async function setHelpful(id, on, user) {
  const x = await InterviewExperience.findOneAndUpdate(
    { _id: id, status: 'published', author: { $ne: user._id } },
    { [on ? '$addToSet' : '$pull']: { helpful: user._id } },
    { returnDocument: 'after', timestamps: false },
  ).lean();
  return x ? { helpful: x.helpful.length, markedHelpful: on } : missing;
}

// ---------- admins ----------

async function adminList(status) {
  const wanted = ['pending', 'published', 'returned'].includes(status) ? status : 'pending';
  const [rows, waiting] = await Promise.all([
    InterviewExperience.find({ status: wanted }).sort(wanted === 'pending' ? { updatedAt: 1 } : { updatedAt: -1 }).limit(100).populate('author', 'name username').lean(),
    InterviewExperience.countDocuments({ status: 'pending' }),
  ]);
  return {
    waiting,
    experiences: rows.map(({ _id, author, helpful, companyKey, reviewedBy, ...x }) => ({ ...x, id: String(_id), author: writer(author), helpful: helpful.length })),
  };
}

async function review(id, body, admin) {
  const publish = body.status === 'published';
  const note = text(body.note).slice(0, LIMITS.note);
  if (!publish && body.status !== 'returned') return bad('Choose publish or send back.');
  if (!publish && !note) return bad('Tell the writer what to change.');
  const x = await InterviewExperience.findOneAndUpdate(
    { _id: id, edits: Number(body.edits), status: { $ne: body.status } },
    { $set: { status: body.status, note: publish ? '' : note, reviewedBy: admin._id, publishedAt: publish ? new Date() : null } },
    { returnDocument: 'after' },
  ).lean();
  if (!x) {
    return await InterviewExperience.exists({ _id: id }) ? { status: 409, message: 'This one has changed since you opened it. Read it again first.' } : missing;
  }
  await notify(x.author, publish
    ? { type: 'interview', title: `Your ${x.company} interview experience is published`, body: 'Thank you for helping other students prepare.', link: `/interviews/${id}` }
    : { type: 'interview', title: `Your ${x.company} interview experience needs a change`, body: note.slice(0, 380), link: `/interviews/${id}/edit` });
  return adminList('pending');
}

/** A deleted account takes its experiences and marks with it. */
async function forget(userId) {
  await InterviewExperience.deleteMany({ author: userId });
  await InterviewExperience.updateMany({ helpful: userId }, { $pull: { helpful: userId } }, { timestamps: false });
}

module.exports = { adminList, change, create, forget, list, mine, one, remove, review, setHelpful };
