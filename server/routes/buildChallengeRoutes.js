// Build Challenges: short project briefs students build and submit as a
// GitHub repo; a reviewer scores them against a rubric. Passing pays XP once.
const express = require('express');
const mongoose = require('mongoose');
const { BuildChallenge, BuildSubmission, CHALLENGE_TYPES, CHALLENGE_DIFFICULTIES, PASS_RATIO } = require('../models/BuildChallenge');
const { protect, optionalAuth, hasStaffRole, isAdmin } = require('../middleware/authMiddleware');
const { createLimiter } = require('../utils/rateLimit');
const { notify } = require('../utils/notify');
const { broadcastUpdate, getBroadcastOptions } = require('../utils/broadcast');
const { syncBadges } = require('../utils/badges');
const { xpGain } = require('../utils/periodXp');
const { recountBirthday } = require('../utils/birthday');
const { dateInIndia } = require('../utils/progress');

const router = express.Router();
const submitLimiter = createLimiter({ windowMs: 60 * 60 * 1000, max: 20, message: 'Too many submissions this hour. Try again later.' });

const isId = (id) => mongoose.Types.ObjectId.isValid(id);
const clean = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/<[^>]*>/g, '').trim().slice(0, max);
const githubUrl = (v) => {
  const s = String(v || '').trim().slice(0, 300);
  return /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?(?:[#?].*)?$/i.test(s) ? s.replace(/\/$/, '') : '';
};
const httpsUrl = (v) => {
  const s = String(v || '').trim().slice(0, 300);
  return /^https:\/\/[^\s<>"]+$/i.test(s) ? s : '';
};
const lines = (v, maxItems, maxLen) => (Array.isArray(v) ? v : String(v || '').split('\n'))
  .map((x) => clean(x, maxLen)).filter(Boolean).slice(0, maxItems);
const isReviewer = (user) => Boolean(user) && hasStaffRole(user, 'project-reviewer');
const maxScoreOf = (c) => c.rubric.reduce((s, r) => s + r.points, 0);

// The student's state on a challenge, from their latest attempt.
function stateOf(attempts) {
  if (!attempts.length) return { status: 'new' };
  const passed = attempts.find((a) => a.status === 'passed');
  const latest = attempts[0];
  return {
    status: passed && latest.status !== 'started' && latest.status !== 'submitted' ? 'passed' : latest.status,
    passed: Boolean(passed),
    attemptId: String(latest._id),
  };
}

const card = (c, state) => ({
  id: String(c._id),
  slug: c.slug,
  title: c.title,
  summary: c.summary,
  type: c.type,
  difficulty: c.difficulty,
  minutes: c.minutes,
  topics: c.topics,
  languages: c.languages,
  xp: c.xp,
  status: c.status,
  my: state || { status: 'new' },
});

const attemptView = (a) => a && ({
  id: String(a._id),
  attempt: a.attempt,
  status: a.status,
  startedAt: a.startedAt,
  submittedAt: a.submittedAt,
  repoUrl: a.repoUrl,
  demoUrl: a.demoUrl,
  notes: a.notes,
  scores: a.status === 'passed' || a.status === 'returned' ? a.scores : [],
  score: a.score,
  maxScore: a.maxScore,
  feedback: a.feedback,
  reviewedAt: a.reviewedAt,
  xp: a.xp,
});

// ---------- Admin / reviewers (before /:slug) ----------

const reviewerOnly = (req, res, next) => (isReviewer(req.user) ? next() : res.status(403).json({ message: 'Not allowed.' }));

router.get('/admin/queue', protect, reviewerOnly, async (req, res) => {
  const status = ['submitted', 'passed', 'returned'].includes(req.query.status) ? req.query.status : 'submitted';
  const rows = await BuildSubmission.find({ status })
    .sort(status === 'submitted' ? { submittedAt: 1 } : { reviewedAt: -1 }).limit(100)
    .populate('user', 'name email username profileImage yearOfStudy').populate('challenge').lean();
  const pending = await BuildSubmission.countDocuments({ status: 'submitted' });
  res.json({
    pending,
    items: rows.filter((r) => r.challenge && r.user).map((r) => ({
      ...attemptView({ ...r, scores: r.scores }),
      scores: r.scores,
      user: { id: String(r.user._id), name: r.user.name, email: r.user.email, year: r.user.yearOfStudy || '' },
      challenge: { id: String(r.challenge._id), slug: r.challenge.slug, title: r.challenge.title, type: r.challenge.type, difficulty: r.challenge.difficulty, rubric: r.challenge.rubric, xp: r.challenge.xp, acceptance: r.challenge.acceptance },
    })),
  });
});

// POST /admin/submissions/:id/review { scores: [{ points, comment }], feedback, decision: pass|return }
router.post('/admin/submissions/:id/review', protect, reviewerOnly, async (req, res) => {
  if (!isId(req.params.id)) return res.status(404).json({ message: 'Submission not found.' });
  const sub = await BuildSubmission.findById(req.params.id);
  if (!sub) return res.status(404).json({ message: 'Submission not found.' });
  if (sub.status !== 'submitted') return res.status(409).json({ message: 'This submission has already been reviewed.' });
  const challenge = await BuildChallenge.findById(sub.challenge);
  if (!challenge) return res.status(404).json({ message: 'Challenge not found.' });

  const decision = req.body?.decision;
  if (!['pass', 'return'].includes(decision)) return res.status(400).json({ message: 'Choose Pass or Return.' });
  const given = Array.isArray(req.body?.scores) ? req.body.scores : [];
  if (given.length !== challenge.rubric.length) return res.status(400).json({ message: 'Score every rubric item.' });
  const scores = [];
  for (let i = 0; i < challenge.rubric.length; i += 1) {
    const points = Number(given[i]?.points);
    if (!Number.isFinite(points) || points < 0 || points > challenge.rubric[i].points) {
      return res.status(400).json({ message: `Item ${i + 1}: points must be 0 to ${challenge.rubric[i].points}.` });
    }
    scores.push({ points: Math.round(points * 2) / 2, comment: clean(given[i]?.comment, 500) });
  }
  const score = scores.reduce((s, x) => s + x.points, 0);
  const maxScore = maxScoreOf(challenge);
  const feedback = clean(req.body?.feedback, 3000);
  if (decision === 'pass' && score < maxScore * PASS_RATIO) {
    return res.status(400).json({ message: `A pass needs at least ${Math.ceil(maxScore * PASS_RATIO)} of ${maxScore} points.` });
  }
  if (decision === 'return' && feedback.length < 5) return res.status(400).json({ message: 'Write some feedback so the student knows what to fix.' });

  const update = { status: decision === 'pass' ? 'passed' : 'returned', scores, score, maxScore, feedback, reviewer: req.user._id, reviewedAt: new Date() };
  // XP on the first pass only.
  if (decision === 'pass' && !(await BuildSubmission.exists({ user: sub.user, challenge: sub.challenge, xp: { $gt: 0 } }))) update.xp = challenge.xp;
  let done;
  try {
    done = await BuildSubmission.findOneAndUpdate({ _id: sub._id, status: 'submitted' }, { $set: update }, { returnDocument: 'after' });
  } catch (error) {
    if (error.code !== 11000) throw error;
    update.xp = 0; // another pass already took the XP
    done = await BuildSubmission.findOneAndUpdate({ _id: sub._id, status: 'submitted' }, { $set: update }, { returnDocument: 'after' });
  }
  if (!done) return res.status(409).json({ message: 'This submission has already been reviewed.' });

  // Its XP counts on the day it was submitted.
  const earnedAt = done.submittedAt || done.reviewedAt;
  if (done.xp) await recountBirthday(sub.user, earnedAt).catch((error) => console.error('Birthday recount error:', error.message));
  if (decision === 'pass') await syncBadges(sub.user).catch(() => {});
  const xp = decision === 'pass' ? (await xpGain(sub.user, 'project', done.xp, dateInIndia(earnedAt)))?.xp ?? done.xp : 0; // after the daily limit
  await notify(sub.user, {
    type: 'project',
    title: decision === 'pass'
      ? `Passed: "${challenge.title}" (${score}/${maxScore})${xp ? ` · +${xp} XP` : ''} 🎉`
      : `Returned with feedback: "${challenge.title}"`,
    body: feedback,
    link: `/projects/challenges/${challenge.slug}`,
  });
  res.json({ submission: attemptView(done) });
});

const CHALLENGE_FIELDS = (body) => {
  const errors = [];
  const title = clean(body.title, 100);
  if (!title) errors.push('Title is required.');
  const rubric = (Array.isArray(body.rubric) ? body.rubric : [])
    .map((r) => ({ criterion: clean(r?.criterion, 300), points: Number(r?.points) }))
    .filter((r) => r.criterion);
  if (!rubric.length) errors.push('Add at least one rubric item.');
  if (rubric.some((r) => !Number.isInteger(r.points) || r.points < 1 || r.points > 50)) errors.push('Rubric points must be whole numbers from 1 to 50.');
  const minutes = Number(body.minutes);
  if (!Number.isInteger(minutes) || minutes < 10 || minutes > 600) errors.push('Time must be 10 to 600 minutes.');
  const xp = Number(body.xp);
  if (!Number.isInteger(xp) || xp < 0 || xp > 500) errors.push('XP must be 0 to 500.');
  if (body.starterRepo && !httpsUrl(body.starterRepo)) errors.push('The starter repo link must start with https://');
  const slug = clean(body.slug || title, 80).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug) errors.push('Give the challenge a title with letters or numbers.');
  return {
    errors,
    value: {
      slug,
      title,
      summary: clean(body.summary, 280),
      type: CHALLENGE_TYPES.includes(body.type) ? body.type : 'implementation',
      difficulty: CHALLENGE_DIFFICULTIES.includes(body.difficulty) ? body.difficulty : 'Easy',
      minutes,
      topics: lines(body.topics, 8, 40),
      languages: lines(body.languages, 8, 30),
      brief: clean(body.brief, 6000),
      requirements: lines(body.requirements, 20, 400),
      acceptance: lines(body.acceptance, 20, 400),
      rubric,
      hints: lines(body.hints, 10, 400),
      starterRepo: httpsUrl(body.starterRepo),
      xp,
      status: ['draft', 'published', 'archived'].includes(body.status) ? body.status : 'draft',
      order: Number.isFinite(Number(body.order)) ? Number(body.order) : 100,
    },
  };
};

router.get('/admin/challenges', protect, reviewerOnly, async (req, res) => {
  const items = await BuildChallenge.find().sort({ order: 1, createdAt: 1 }).lean();
  const counts = await BuildSubmission.aggregate([{ $group: { _id: { c: '$challenge', s: '$status' }, n: { $sum: 1 } } }]);
  const by = new Map();
  counts.forEach(({ _id, n }) => { const k = String(_id.c); by.set(k, { ...(by.get(k) || {}), [_id.s]: n }); });
  res.json({ items: items.map((c) => ({ ...c, id: String(c._id), counts: by.get(String(c._id)) || {} })) });
});

async function saveChallenge(req, res, existing) {
  const { errors, value } = CHALLENGE_FIELDS(req.body || {});
  if (errors.length) return res.status(400).json({ message: errors[0], errors });
  const clash = await BuildChallenge.findOne({ slug: value.slug, ...(existing ? { _id: { $ne: existing._id } } : {}) }).select('_id').lean();
  if (clash) return res.status(409).json({ message: `The link name "${value.slug}" is already used.` });
  const wasPublished = existing?.status === 'published';
  const saved = existing
    // createdBy also marks a starter challenge as edited, so the seed script leaves it alone.
    ? await BuildChallenge.findByIdAndUpdate(existing._id, { $set: { ...value, createdBy: existing.createdBy || req.user._id } }, { returnDocument: 'after', runValidators: true })
    : await BuildChallenge.create({ ...value, createdBy: req.user._id });
  if (isAdmin(req.user) && saved.status === 'published' && !wasPublished && req.body?.announce) {
    await broadcastUpdate({
      title: `New build challenge: ${saved.title}`,
      body: saved.summary,
      link: `/projects/challenges/${saved.slug}`,
      ...getBroadcastOptions(req.body),
    });
  }
  return res.status(existing ? 200 : 201).json({ challenge: { ...saved.toObject(), id: String(saved._id) } });
}

router.post('/admin/challenges', protect, reviewerOnly, (req, res) => saveChallenge(req, res, null));

router.put('/admin/challenges/:id', protect, reviewerOnly, async (req, res) => {
  if (!isId(req.params.id)) return res.status(404).json({ message: 'Challenge not found.' });
  const existing = await BuildChallenge.findById(req.params.id).lean();
  if (!existing) return res.status(404).json({ message: 'Challenge not found.' });
  return saveChallenge(req, res, existing);
});

// Delete if nobody has attempted it; otherwise archive (keeps grades and XP).
router.delete('/admin/challenges/:id', protect, reviewerOnly, async (req, res) => {
  if (!isId(req.params.id)) return res.status(404).json({ message: 'Challenge not found.' });
  if (await BuildSubmission.exists({ challenge: req.params.id })) {
    await BuildChallenge.updateOne({ _id: req.params.id }, { status: 'archived' });
    return res.json({ archived: true, message: 'Students have attempted this challenge, so it was archived instead of deleted.' });
  }
  const r = await BuildChallenge.deleteOne({ _id: req.params.id });
  if (!r.deletedCount) return res.status(404).json({ message: 'Challenge not found.' });
  res.json({ deleted: true });
});

// ---------- Students ----------

router.get('/', optionalAuth, async (req, res) => {
  const filter = { status: 'published' };
  if (CHALLENGE_TYPES.includes(req.query.type)) filter.type = req.query.type;
  if (CHALLENGE_DIFFICULTIES.includes(req.query.difficulty)) filter.difficulty = req.query.difficulty;
  const q = clean(req.query.q, 80);
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: rx }, { summary: rx }, { topics: rx }, { languages: rx }];
  }
  const items = await BuildChallenge.find(filter).sort({ order: 1, createdAt: 1 }).lean();
  const mine = req.user
    ? await BuildSubmission.find({ user: req.user._id, challenge: { $in: items.map((c) => c._id) } }).sort({ createdAt: -1 }).lean()
    : [];
  const byChallenge = new Map();
  mine.forEach((a) => { const k = String(a.challenge); byChallenge.set(k, [...(byChallenge.get(k) || []), a]); });
  let cards = items.map((c) => card(c, stateOf(byChallenge.get(String(c._id)) || [])));
  if (['new', 'started', 'submitted', 'passed', 'returned'].includes(req.query.status)) cards = cards.filter((c) => c.my.status === req.query.status);
  const passedCount = [...byChallenge.values()].filter((list) => list.some((a) => a.status === 'passed')).length;
  res.json({ items: cards, passed: passedCount });
});

router.get('/mine', protect, async (req, res) => {
  const rows = await BuildSubmission.find({ user: req.user._id }).sort({ createdAt: -1 }).populate('challenge', 'slug title type difficulty xp').lean();
  res.json({ attempts: rows.filter((r) => r.challenge).map((r) => ({ ...attemptView(r), challenge: { slug: r.challenge.slug, title: r.challenge.title, type: r.challenge.type, difficulty: r.challenge.difficulty } })) });
});

router.get('/:slug', optionalAuth, async (req, res) => {
  const c = await BuildChallenge.findOne({ slug: String(req.params.slug).toLowerCase(), status: 'published' }).lean();
  if (!c) return res.status(404).json({ message: 'Challenge not found.' });
  const attempts = req.user ? await BuildSubmission.find({ user: req.user._id, challenge: c._id }).sort({ createdAt: -1 }).lean() : [];
  const state = stateOf(attempts);
  // Others' passing repos are shown only once you have passed (like a solutions tab).
  let solutions = [];
  if (state.passed) {
    const rows = await BuildSubmission.find({ challenge: c._id, status: 'passed', user: { $ne: req.user._id } })
      .sort({ score: -1, reviewedAt: -1 }).limit(10).populate('user', 'name').lean();
    solutions = rows.filter((r) => r.user).map((r) => ({ name: r.user.name, repoUrl: r.repoUrl, score: r.score, maxScore: r.maxScore }));
  }
  const passCount = await BuildSubmission.distinct('user', { challenge: c._id, status: 'passed' });
  res.json({
    challenge: {
      ...card(c, state),
      brief: c.brief,
      requirements: c.requirements,
      acceptance: c.acceptance,
      rubric: c.rubric,
      maxScore: maxScoreOf(c),
      passScore: Math.ceil(maxScoreOf(c) * PASS_RATIO),
      hints: c.hints,
      starterRepo: c.starterRepo,
      passedBy: passCount.length,
    },
    attempts: attempts.map(attemptView),
    solutions,
  });
});

router.post('/:slug/start', protect, async (req, res) => {
  const c = await BuildChallenge.findOne({ slug: String(req.params.slug).toLowerCase(), status: 'published' }).lean();
  if (!c) return res.status(404).json({ message: 'Challenge not found.' });
  const open = await BuildSubmission.findOne({ user: req.user._id, challenge: c._id, status: { $in: ['started', 'submitted'] } }).lean();
  if (open) return res.json({ attempt: attemptView(open) });
  const count = await BuildSubmission.countDocuments({ user: req.user._id, challenge: c._id });
  try {
    const a = await BuildSubmission.create({ user: req.user._id, challenge: c._id, attempt: count + 1, status: 'started', startedAt: new Date() });
    res.status(201).json({ attempt: attemptView(a) });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const again = await BuildSubmission.findOne({ user: req.user._id, challenge: c._id, status: { $in: ['started', 'submitted'] } }).lean();
    res.json({ attempt: attemptView(again) });
  }
});

// POST /:slug/submit { repoUrl, demoUrl?, notes? }
router.post('/:slug/submit', protect, submitLimiter, async (req, res) => {
  const c = await BuildChallenge.findOne({ slug: String(req.params.slug).toLowerCase(), status: 'published' }).lean();
  if (!c) return res.status(404).json({ message: 'Challenge not found.' });
  const repoUrl = githubUrl(req.body?.repoUrl);
  if (!repoUrl) return res.status(400).json({ message: 'Paste your GitHub repository link, like https://github.com/you/project' });
  if (req.body?.demoUrl && !httpsUrl(req.body.demoUrl)) return res.status(400).json({ message: 'The demo link must start with https://' });
  const fields = { repoUrl, demoUrl: httpsUrl(req.body?.demoUrl), notes: clean(req.body?.notes, 2000), status: 'submitted', submittedAt: new Date() };
  // Submit the open attempt (start one if needed). An attempt already under review can't be replaced.
  const sent = await BuildSubmission.findOneAndUpdate(
    { user: req.user._id, challenge: c._id, status: 'started' },
    { $set: fields },
    { returnDocument: 'after' },
  );
  if (sent) return res.json({ attempt: attemptView(sent) });
  if (await BuildSubmission.exists({ user: req.user._id, challenge: c._id, status: 'submitted' })) {
    return res.status(409).json({ message: 'Your last submission is still being reviewed.' });
  }
  const count = await BuildSubmission.countDocuments({ user: req.user._id, challenge: c._id });
  try {
    const a = await BuildSubmission.create({ user: req.user._id, challenge: c._id, attempt: count + 1, startedAt: new Date(), ...fields });
    res.status(201).json({ attempt: attemptView(a) });
  } catch (error) {
    if (error.code !== 11000) throw error;
    res.status(409).json({ message: 'Your last submission is still being reviewed.' });
  }
});

module.exports = router;
