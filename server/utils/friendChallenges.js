// Challenge a friend: one topic, five questions, five minutes, one go each.
// Nobody sees an answer or another player's score until they have finished.
// No XP: it can't move the leaderboard, and a question whose solution was shown
// earns none in practice afterwards either.
const { randomInt } = require('crypto');
const FriendChallenge = require('../models/FriendChallenge');
const { AptitudeQuestion, AptitudeProgress } = require('../models/Aptitude');
const { topicIndex } = require('../data/aptitudeTopics');
const { addMistakes } = require('./revision');
const { notify } = require('./notify');

const COUNT = 5;
const SECONDS = 300;
const GRACE_MS = 10000;
const OPEN_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PLAYERS = 20;
const A_DAY = 10; // new challenges per member

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const newCode = () => Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const CODE = new RegExp(`^[${LETTERS}]{10}$`);

const missing = { status: 404, message: 'This challenge could not be found. The link may be wrong, or it’s more than 30 days old.' };
const nameOf = (u) => u?.name || 'A former member';
const topicName = (slug) => topicIndex.get(slug)?.name || slug;
const sameUser = (a, b) => String(a?._id || a) === String(b?._id || b);
const playerOf = (c, user) => (user ? c.players.find((p) => sameUser(p.user, user)) : null);
const deadlineOf = (p) => new Date(p.startedAt.getTime() + SECONDS * 1000);
const overdue = (p, now) => !p.finishedAt && now.getTime() > deadlineOf(p).getTime() + GRACE_MS;

async function questionsOf(c) {
  const byId = new Map((await AptitudeQuestion.find({ _id: { $in: c.questions } }).lean()).map((q) => [String(q._id), q]));
  return c.questions.map((id) => byId.get(String(id)) || null);
}

const ask = (q) => (q ? { id: String(q._id), statement: q.statement, options: q.options, difficulty: q.difficulty } : null);

/** Saves a player's answers, once. Returns null if they had already finished. */
async function finish(c, user, sent, now) {
  const player = playerOf(c, user);
  const questions = await questionsOf(c);
  const answers = questions.map((q, i) => (q && Number.isInteger(sent[i]) && sent[i] >= 0 && sent[i] < q.options.length ? sent[i] : -1));
  const right = questions.map((q, i) => Boolean(q) && answers[i] === q.answer);
  const seconds = Math.min(SECONDS, Math.max(1, Math.round((now - player.startedAt) / 1000)));
  const saved = await FriendChallenge.findOneAndUpdate(
    { _id: c._id, players: { $elemMatch: { user: user._id, finishedAt: null } } },
    { $set: { 'players.$.finishedAt': now, 'players.$.answers': answers, 'players.$.correct': right.filter(Boolean).length, 'players.$.seconds': seconds } },
    { returnDocument: 'after' },
  ).lean();
  if (!saved) return null;

  const ids = (keep) => questions.filter((q, i) => q && keep(i)).map((q) => q._id);
  const shown = ids((i) => !right[i]);
  if (shown.length) await AptitudeProgress.updateOne({ user: user._id }, { $addToSet: { revealed: { $each: shown } } }, { upsert: true });
  await addMistakes(user._id, ids((i) => answers[i] !== -1 && !right[i]).map(String), now);
  if (!sameUser(c.creator, user)) {
    await notify(c.creator, { type: 'challenge', title: `${user.name} finished your ${topicName(c.topic)} challenge`, body: 'See who did better.', link: `/aptitude/challenge/${c.code}` });
  }
  return saved;
}

async function load(code) {
  return CODE.test(code) ? FriendChallenge.findOne({ code }).lean() : null;
}

/** What this person may see of a challenge right now. */
async function view(c, user, now) {
  await FriendChallenge.populate(c, [{ path: 'creator', select: 'name username' }, { path: 'players.user', select: 'name username' }]);
  const me = playerOf(c, user);
  const out = {
    code: c.code,
    topic: c.topic,
    topicName: topicName(c.topic),
    count: c.questions.length,
    seconds: SECONDS,
    by: nameOf(c.creator),
    mine: Boolean(user) && sameUser(c.creator, user),
    expiresAt: c.expiresAt,
    open: c.expiresAt > now,
    full: c.players.length >= MAX_PLAYERS,
    state: !me ? 'new' : me.finishedAt ? 'done' : 'started',
  };
  if (out.state === 'new') return out;
  const questions = await questionsOf(c);
  if (out.state === 'started') return { ...out, questions: questions.map(ask), deadline: deadlineOf(me), serverNow: now };
  return {
    ...out,
    questions: questions.map((q, i) => q && { ...ask(q), answer: q.answer, explanation: q.explanation, shortcut: q.shortcut, selected: me.answers[i] }),
    players: c.players.filter((p) => p.finishedAt)
      .sort((a, b) => b.correct - a.correct || a.seconds - b.seconds)
      .map((p) => ({ name: nameOf(p.user), username: p.user?.username || '', you: sameUser(p.user, user), correct: p.correct, seconds: p.seconds })),
    playing: c.players.filter((p) => !p.finishedAt && !overdue(p, now)).length,
  };
}

/** Ran out of time without sending: that was their go. */
async function settle(c, user, now) {
  const me = playerOf(c, user);
  return me && overdue(me, now) ? (await finish(c, user, [], now)) || load(c.code) : c;
}

async function get(code, user, now = new Date(Date.now())) {
  const c = await load(code);
  return c ? { challenge: await view(await settle(c, user, now), user, now) } : missing;
}

async function create(topic, user, now = new Date(Date.now())) {
  if (typeof topic !== 'string' || !topicIndex.has(topic)) return { status: 400, message: 'Choose a topic.' };
  if (await FriendChallenge.countDocuments({ creator: user._id, createdAt: { $gt: new Date(now - 24 * 60 * 60 * 1000) } }) >= A_DAY) {
    return { status: 429, message: `You can start ${A_DAY} challenges a day. Come back tomorrow.` };
  }
  const picked = await AptitudeQuestion.aggregate([{ $match: { status: 'published', topic } }, { $sample: { size: COUNT } }, { $project: { _id: 1 } }]);
  // $sample can repeat a document on rare occasions.
  const questions = [...new Set(picked.map((q) => String(q._id)))];
  if (questions.length < COUNT) return { status: 409, message: 'That topic doesn’t have enough questions yet. Choose another.' };
  const c = await FriendChallenge.create({ code: newCode(), creator: user._id, topic, questions, createdAt: now, expiresAt: new Date(now.getTime() + OPEN_MS) });
  return { status: 201, code: c.code };
}

async function start(code, user, now = new Date(Date.now())) {
  const c = await load(code);
  if (!c) return missing;
  if (!playerOf(c, user)) {
    if (c.expiresAt <= now) return { status: 410, message: 'This challenge has closed. Links work for 7 days.' };
    // The filter keeps a double tap from giving two goes, and the list from growing past the limit.
    const joined = await FriendChallenge.updateOne(
      { _id: c._id, 'players.user': { $ne: user._id }, [`players.${MAX_PLAYERS - 1}`]: { $exists: false } },
      { $push: { players: { user: user._id, startedAt: now } } },
    );
    if (!joined.modifiedCount && !playerOf(await load(code), user)) return { status: 409, message: `This challenge is full. ${MAX_PLAYERS} people have taken it.` };
  }
  return get(code, user, now);
}

async function submit(code, answers, user, now = new Date(Date.now())) {
  const c = await load(code);
  if (!c) return missing;
  const me = playerOf(c, user);
  if (!me) return { status: 409, message: 'Start the challenge first.' };
  if (!me.finishedAt) await finish(c, user, overdue(me, now) || !Array.isArray(answers) ? [] : answers, now);
  return get(code, user, now);
}

async function mine(user, now = new Date(Date.now())) {
  const rows = await FriendChallenge.find({ $or: [{ creator: user._id }, { 'players.user': user._id }] })
    .sort({ createdAt: -1 }).limit(20).populate('creator', 'name').lean();
  return {
    challenges: rows.map((c) => {
      const me = playerOf(c, user);
      const done = Boolean(me && (me.finishedAt || overdue(me, now)));
      return {
        code: c.code,
        topicName: topicName(c.topic),
        by: nameOf(c.creator),
        mine: sameUser(c.creator, user),
        open: c.expiresAt > now,
        done,
        others: c.players.filter((p) => p.finishedAt && !sameUser(p.user, user)).length,
        ...(done ? { correct: me.correct, count: c.questions.length } : {}),
      };
    }),
  };
}

/** Topics with enough questions for a challenge. */
async function topics() {
  const rows = await AptitudeQuestion.aggregate([{ $match: { status: 'published' } }, { $group: { _id: '$topic', n: { $sum: 1 } } }, { $match: { n: { $gte: COUNT } } }]);
  return { topics: rows.map((r) => r._id).filter((slug) => topicIndex.has(slug)) };
}

/** A deleted account takes the challenges it made, and its scores, with it. */
async function forget(userId) {
  await FriendChallenge.deleteMany({ creator: userId });
  await FriendChallenge.updateMany({ 'players.user': userId }, { $pull: { players: { user: userId } } });
}

module.exports = { create, forget, get, mine, start, submit, topics };
