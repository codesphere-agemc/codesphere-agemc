// The Lost Commit: a treasure hunt from 1 to 5 January 2027.
//
// - One clue a day, at 7 PM India time. Each hides on a page of the site; older
//   clues stay open. Solving one gives a piece of the lost commit's id, and the
//   last clue needs the first four pieces.
// - Every member gets their own numbers, made from a secret seed, so an answer
//   passed around doesn't work for anyone else.
// - Clues and answers are uploaded by an admin (/admin/new-year) and stay in the
//   database. The page a clue hides on is never sent to the browser either: the
//   browser asks "is there anything here?".
const crypto = require('crypto');
const { Hunt, HuntProgress } = require('../models/Hunt');
const User = require('../models/User');
const UserBadge = require('../models/UserBadge');
const { badgesById, publicBadge } = require('./badges');
const { displayName } = require('./launch');
const { teamMemberIds } = require('./teamMembers');
const { calculate } = require('./huntMaths');
const { HUNT_XP } = require('./activity');

const KEY = 'lost-commit-2027';
const DAYS = 5;
const DAY_MS = 86400000;
const STARTS_AT = new Date('2027-01-01T19:00:00+05:30').getTime();
const ENDS_AT = new Date('2027-01-11T00:00:00+05:30').getTime(); // open until the end of Sunday 10 January
const GOLD_PLACES = 10;
const MEDAL_PLACES = 3;
const TRIES = 3; // wrong answers before a short wait
const WAIT_MS = 30 * 1000;
const MAX_WAIT_MS = 5 * 60 * 1000;
const CACHE_MS = 10 * 1000;
const PLACING_MS = 10 * 1000; // a place that was never written down may be asked for again

const opensAt = (day) => STARTS_AT + (day - 1) * DAY_MS;
// A clue's hint opens together with the next clue, a day later.
const hintAt = (day) => opensAt(day) + DAY_MS;

// ---------- settings ----------

let cached = null; // { at, hunt }

async function getHunt() {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.hunt;
  let hunt = await Hunt.findOne({ key: KEY }).lean();
  if (!hunt) {
    // The seed never changes afterwards: it decides everyone's numbers.
    hunt = await Hunt.findOneAndUpdate(
      { key: KEY },
      { $setOnInsert: { seed: crypto.randomBytes(24).toString('hex') } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    ).lean();
  }
  cached = { at: Date.now(), hunt };
  return hunt;
}

async function saveHunt(changes, adminId) {
  await getHunt();
  const hunt = await Hunt.findOneAndUpdate({ key: KEY }, { $set: { ...changes, updatedBy: adminId } }, { returnDocument: 'after' }).lean();
  cached = { at: Date.now(), hunt };
  return hunt;
}

// ---------- a member's own numbers ----------

function number(seed, userId, name, min, max) {
  const hash = crypto.createHmac('sha256', seed).update(`${userId}:${name}`).digest();
  return min + (hash.readUIntBE(0, 6) % (max - min + 1));
}

// A piece of the commit id: two characters, 10 to ff.
const pieceValue = (hunt, userId, day) => number(hunt.seed, userId, `piece${day}`, 16, 255);
const piece = (hunt, userId, day) => pieceValue(hunt, userId, day).toString(16);
const commitOf = (hunt, userId) => Array.from({ length: DAYS }, (_, i) => piece(hunt, userId, i + 1)).join('');

// Everything a clue's text can use: its own values, and p1..p5.
function valuesFor(hunt, clue, userId) {
  const values = {};
  for (let day = 1; day <= DAYS; day += 1) values[`p${day}`] = pieceValue(hunt, userId, day);
  Object.entries(clue.vars || {}).forEach(([name, rule]) => {
    values[name] = Array.isArray(rule)
      ? number(hunt.seed, userId, `${clue.day}:${name}`, rule[0], rule[1])
      : calculate(rule, values);
  });
  return values;
}

// "Add {{a}} and {{a * 2}}" -> "Add 12 and 24". {{p1 | hex}} -> "a3".
const fill = (text, values) => String(text || '').replace(/\{\{([^}]+)\}\}/g, (all, inside) => {
  const [sum, format] = inside.split('|').map((part) => part.trim());
  const value = calculate(sum, values);
  return format === 'hex' ? value.toString(16) : String(Math.round(value * 1e6) / 1e6);
});

const answerFor = (hunt, clue, userId) => calculate(clue.answer, valuesFor(hunt, clue, userId));

function isRight(hunt, clue, userId, given) {
  const text = String(given ?? '').trim().replace(/[\s,]/g, '');
  if (!/^-?\d{1,15}(\.\d{1,6})?$/.test(text)) return false;
  return Math.abs(Number(text) - answerFor(hunt, clue, userId)) < 1e-6;
}

// ---------- an admin's clue file ----------

const TEXTS = { title: 80, riddle: 300, story: 600, body: 3000, hint: 500, after: 400 };

// Returns { error } naming the clue to fix, or { clues } ready to save.
function readClues(list) {
  if (!Array.isArray(list) || list.length !== DAYS) return { error: `The file needs ${DAYS} clues.` };
  const clues = [];
  for (let i = 0; i < DAYS; i += 1) {
    const day = i + 1;
    const raw = list[i] || {};
    const fail = (message) => ({ error: `Clue ${day}: ${message}` });
    if (raw.day !== day) return fail(`"day" should be ${day}.`);
    const clue = { day };
    for (const [name, max] of Object.entries(TEXTS)) {
      const text = typeof raw[name] === 'string' ? raw[name].trim() : '';
      if (!text) return fail(`"${name}" is missing.`);
      if (text.length > max) return fail(`"${name}" is longer than ${max} characters.`);
      clue[name] = text;
    }
    if (typeof raw.page !== 'string' || !/^\/[\w/-]*$/.test(raw.page)) return fail('"page" should be a path like /forum.');
    clue.page = raw.page.length > 1 ? raw.page.replace(/\/+$/, '') : '/';
    clue.answer = String(raw.answer ?? '');
    clue.vars = {};
    for (const [name, rule] of Object.entries(raw.vars || {})) {
      if (!/^[a-z]\w{0,19}$/i.test(name) || /^p\d$/.test(name)) return fail(`"${name}" can't be used as a name.`);
      const range = Array.isArray(rule) && rule.length === 2 && rule.every(Number.isInteger) && rule[0] < rule[1];
      if (!range && typeof rule !== 'string') return fail(`"${name}" should be [from, to] or a sum.`);
      clue.vars[name] = rule;
    }
    // A clue can only use pieces the member already has.
    const later = JSON.stringify([clue.body, clue.story, clue.hint, clue.answer, clue.vars]).match(/\bp([1-9])\b/g) || [];
    if (later.some((p) => Number(p.slice(1)) >= day)) return fail('it uses a piece the member doesn’t have yet.');
    try {
      // Many members' numbers, so a sum that fails for a few is caught here.
      for (let n = 0; n < 200; n += 1) {
        const hunt = { seed: 'check' };
        const values = valuesFor(hunt, clue, `member${n}`);
        ['story', 'body', 'hint', 'after'].forEach((name) => fill(clue[name], values));
        if (!Number.isInteger(answerFor(hunt, clue, `member${n}`))) return fail('the answer isn’t always a whole number.');
      }
    } catch (error) {
      return fail(error.message);
    }
    clues.push(clue);
  }
  if (new Set(clues.map((c) => c.page)).size !== DAYS) return { error: 'Two clues hide on the same page.' };
  return { clues };
}

// ---------- playing ----------

const clueOf = (hunt, day) => hunt.clues.find((c) => c.day === Number(day));
const solvedDays = (progress) => (progress?.solved || []).map((s) => s.day);
const isOpen = (day, { now, preview }) => preview || now >= opensAt(day);
const ended = ({ now, preview }) => !preview && now >= ENDS_AT;

// What the member reads once they have found a clue.
function clueView(hunt, clue, userId, progress, { now, preview }) {
  const values = valuesFor(hunt, clue, userId);
  const solved = solvedDays(progress).includes(clue.day);
  return {
    day: clue.day,
    title: clue.title,
    story: fill(clue.story, values),
    body: fill(clue.body, values),
    hint: preview || now >= hintAt(clue.day) ? fill(clue.hint, values) : null,
    hintAt: hintAt(clue.day),
    solved,
    lockedMs: Math.max(0, (progress?.lockedUntil ? new Date(progress.lockedUntil).getTime() : 0) - now),
    ...(solved ? { piece: piece(hunt, userId, clue.day), after: fill(clue.after, values) } : {}),
  };
}

// The last clue can't be read before the first four pieces are in place.
const missingFor = (day, progress, { preview }) => {
  if (day !== DAYS || preview) return [];
  const have = solvedDays(progress);
  return Array.from({ length: DAYS - 1 }, (_, i) => i + 1).filter((d) => !have.includes(d));
};

async function firstFinishers(limit = GOLD_PLACES) {
  const rows = await HuntProgress.find({ place: { $gte: 1, $lte: limit } }).sort({ place: 1 }).populate('user', 'name').lean();
  return rows.filter((r) => r.user).map((r) => ({ place: r.place, name: displayName(r.user.name), at: r.finishedAt }));
}

// ---------- certificates for the first ten ----------

// Made from the secret seed, so a code can't be guessed and needs no saving.
const CODE_LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
function certificateCode(hunt, userId) {
  const hash = crypto.createHmac('sha256', hunt.seed).update(`${userId}:certificate`).digest();
  const letters = Array.from(hash.subarray(0, 10), (byte) => CODE_LETTERS[byte % 32]).join('');
  return `${letters.slice(0, 5)}-${letters.slice(5)}`;
}
const hasCertificate = (progress) => Boolean(progress?.place && progress.place <= GOLD_PLACES);

/** What a certificate says. Anyone with its code can check it, also after the hunt. */
async function certificate(code, viewer) {
  const wanted = String(code || '').toUpperCase();
  if (!/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/.test(wanted)) return { status: 404, message: 'There is no certificate with that code.' };
  const hunt = await getHunt();
  const rows = await HuntProgress.find({ place: { $gte: 1, $lte: GOLD_PLACES } }).populate('user', 'name').lean();
  const row = rows.find((r) => r.user && certificateCode(hunt, r.user._id) === wanted);
  if (!row) return { status: 404, message: 'There is no certificate with that code.' };
  return {
    code: wanted,
    name: row.user.name,
    place: row.place,
    finishedAt: row.finishedAt,
    commit: commitOf(hunt, row.user._id),
    mine: Boolean(viewer) && String(viewer._id) === String(row.user._id),
  };
}

/** The medal of one of the first three, for their profile: { place, line } or null. */
async function medalOf(userId) {
  const progress = await HuntProgress.findOne({ user: userId, place: { $gte: 1, $lte: MEDAL_PLACES } }).select('place').lean();
  if (!progress) return null;
  const hunt = await getHunt();
  return { place: progress.place, line: commitOf(hunt, userId) };
}

// The hunt page: what is open, what I have, who finished first.
async function overview(user, options) {
  const hunt = await getHunt();
  const ready = hunt.clues.length === DAYS;
  if (!ready || (!hunt.enabled && !options.preview)) return { open: false, now: options.now };
  const [progress, first, players, finishers] = await Promise.all([
    user && !options.preview ? HuntProgress.findOne({ user: user._id }).lean() : null,
    firstFinishers(),
    HuntProgress.countDocuments({ 'solved.0': { $exists: true } }),
    HuntProgress.countDocuments({ finishedAt: { $ne: null } }),
  ]);
  const have = solvedDays(progress);
  return {
    open: true,
    now: options.now,
    startsAt: STARTS_AT,
    endsAt: ENDS_AT,
    ended: ended(options),
    signedIn: Boolean(user),
    xp: HUNT_XP,
    goldPlaces: GOLD_PLACES,
    days: hunt.clues.map((clue) => {
      const open = isOpen(clue.day, options);
      const solved = have.includes(clue.day);
      return {
        day: clue.day,
        opensAt: opensAt(clue.day),
        open,
        // Nothing about a clue leaves the server before its time.
        ...(open ? { title: clue.title, riddle: clue.riddle, needs: missingFor(clue.day, progress, options) } : {}),
        found: solved || (progress?.found || []).includes(clue.day),
        solved,
        piece: solved ? piece(hunt, user._id, clue.day) : null,
      };
    }),
    finishedAt: progress?.finishedAt || null,
    place: progress?.place || null,
    ranked: progress?.ranked || false,
    certificate: hasCertificate(progress) ? certificateCode(hunt, user._id) : null,
    first,
    players,
    finishers,
  };
}

const cleanPath = (path) => {
  const text = String(path || '').split(/[?#]/)[0].slice(0, 200);
  return text.length > 1 ? text.replace(/\/+$/, '') : text;
};

// Is a clue hiding on this page that the member hasn't solved? -> day or null
async function hiddenHere(user, path, options) {
  const hunt = await getHunt();
  if ((!hunt.enabled && !options.preview) || ended(options)) return null;
  const clue = hunt.clues.find((c) => c.page === cleanPath(path));
  if (!clue || !isOpen(clue.day, options)) return null;
  if (options.preview) return clue.day;
  const progress = await HuntProgress.findOne({ user: user._id }).select('solved').lean();
  return solvedDays(progress).includes(clue.day) ? null : clue.day;
}

/** Read a clue: found on its page (path), or found before (from the hunt page). */
async function openClue(user, { day, path }, options) {
  const hunt = await getHunt();
  if (!hunt.enabled && !options.preview) return { status: 404, message: 'The hunt isn’t open.' };
  const clue = clueOf(hunt, day);
  if (!clue || !isOpen(clue.day, options)) return { status: 404, message: 'That clue isn’t open yet.' };
  let progress = options.preview ? null : await HuntProgress.findOne({ user: user._id }).lean();
  const known = options.preview || (progress?.found || []).includes(clue.day);
  if (!known) {
    if (cleanPath(path) !== clue.page) return { status: 404, message: 'You haven’t found that clue yet.' };
    if (ended(options)) return { status: 409, message: 'The hunt has ended.' };
    progress = await HuntProgress.findOneAndUpdate(
      { user: user._id }, { $addToSet: { found: clue.day } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    ).lean();
  }
  const needs = missingFor(clue.day, progress, options);
  if (needs.length) return { clue: { day: clue.day, title: clue.title, needs } };
  return { clue: clueView(hunt, clue, user._id, progress, options) };
}

// Places are counted by the database, so two people finishing together can
// never get the same one. Safe to run again if a try was cut short.
async function finish(user, at) {
  const [team, member] = await Promise.all([teamMemberIds(), User.exists({ _id: user._id, role: 'user' })]);
  const ranked = Boolean(member) && !team.has(String(user._id));
  await HuntProgress.updateOne({ user: user._id, finishedAt: null }, { $set: { finishedAt: at, ranked } });
  // Only one request may take a number for this member: with a double tap, the
  // second would use up the next person's place.
  const claimed = await HuntProgress.updateOne(
    { user: user._id, ranked: true, place: null, $or: [{ placingAt: null }, { placingAt: { $lt: new Date(at.getTime() - PLACING_MS) } }] },
    { $set: { placingAt: at } },
  );
  if (claimed.modifiedCount) {
    const { finishers: place } = await Hunt.findOneAndUpdate({ key: KEY }, { $inc: { finishers: 1 } }, { returnDocument: 'after' }).lean();
    await HuntProgress.updateOne({ user: user._id }, { $set: { place } });
  }
  let progress = await HuntProgress.findOne({ user: user._id }).lean();
  for (let tries = 0; progress.ranked && !progress.place && tries < 20; tries += 1) {
    await new Promise((resolve) => { setTimeout(resolve, 100); }); // eslint-disable-line no-await-in-loop
    progress = await HuntProgress.findOne({ user: user._id }).lean(); // eslint-disable-line no-await-in-loop
  }
  if (!member) return { progress, newBadges: [] };
  const ids = ['first-commit-2027', ...(progress.place && progress.place <= GOLD_PLACES ? ['first-commit-2027-gold'] : [])];
  const newBadges = [];
  for (const badgeId of ids) {
    const saved = await UserBadge.updateOne( // eslint-disable-line no-await-in-loop
      { user: user._id, badgeId },
      { $setOnInsert: { user: user._id, badgeId, earnedAt: at, seen: true, note: progress.place ? `Finished no. ${progress.place}` : '' } },
      { upsert: true },
    );
    if (saved.upsertedCount) newBadges.push(publicBadge(badgesById.get(badgeId)));
  }
  return { progress, newBadges };
}

/** Returns { status, message, lockedMs } when refused, else { right, ... }. */
async function answer(user, { day, answer: given }, options) {
  const hunt = await getHunt();
  if (!hunt.enabled && !options.preview) return { status: 404, message: 'The hunt isn’t open.' };
  if (ended(options)) return { status: 409, message: 'The hunt has ended.' };
  const clue = clueOf(hunt, day);
  if (!clue || !isOpen(clue.day, options)) return { status: 404, message: 'That clue isn’t open yet.' };
  if (!String(given ?? '').trim()) return { status: 400, message: 'Type your answer first.' };

  const values = valuesFor(hunt, clue, user._id);
  const found = { right: true, day: clue.day, piece: piece(hunt, user._id, clue.day), after: fill(clue.after, values) };
  if (options.preview) return isRight(hunt, clue, user._id, given) ? found : { right: false, lockedMs: 0 };

  const progress = await HuntProgress.findOne({ user: user._id }).lean();
  if (!(progress?.found || []).includes(clue.day)) return { status: 409, message: 'Find the clue on the site first.' };
  if (missingFor(clue.day, progress, options).length) return { status: 409, message: 'You need the first four pieces.' };
  const done = solvedDays(progress).includes(clue.day);
  const lockedMs = (progress.lockedUntil ? progress.lockedUntil.getTime() : 0) - options.now;
  if (!done && lockedMs > 0) return { status: 429, message: 'Take a short break and check your working.', lockedMs };

  if (!done && !isRight(hunt, clue, user._id, given)) {
    const after = await HuntProgress.findOneAndUpdate({ user: user._id }, { $inc: { wrong: 1 } }, { returnDocument: 'after' }).lean();
    if (after.wrong % TRIES) return { right: false, lockedMs: 0, triesLeft: TRIES - (after.wrong % TRIES) };
    const wait = Math.min(MAX_WAIT_MS, WAIT_MS * (after.wrong / TRIES));
    await HuntProgress.updateOne({ user: user._id }, { $set: { lockedUntil: new Date(options.now + wait) } });
    return { right: false, lockedMs: wait };
  }

  const at = new Date(options.now);
  // Only the first of two quick taps counts.
  await HuntProgress.updateOne(
    { user: user._id, 'solved.day': { $ne: clue.day } },
    { $push: { solved: { day: clue.day, at } }, $set: { wrong: 0, lockedUntil: null } },
  );
  if (clue.day !== DAYS) return found;
  const { progress: final, newBadges } = await finish(user, at);
  return { ...found, finished: true, place: final.place, xp: HUNT_XP, newBadges };
}

// ---------- admin ----------

async function adminView(adminId) {
  const hunt = await getHunt();
  const [perDay, players, finished] = await Promise.all([
    HuntProgress.aggregate([{ $unwind: '$solved' }, { $group: { _id: '$solved.day', n: { $sum: 1 } } }]),
    HuntProgress.countDocuments({ 'found.0': { $exists: true } }),
    HuntProgress.find({ finishedAt: { $ne: null } }).sort({ place: 1, finishedAt: 1 }).limit(50)
      .populate('user', 'name username').lean(),
  ]);
  const solvedBy = new Map(perDay.map((d) => [d._id, d.n]));
  return {
    enabled: hunt.enabled,
    startsAt: STARTS_AT,
    endsAt: ENDS_AT,
    players,
    clues: hunt.clues.map((clue) => ({
      day: clue.day,
      title: clue.title,
      page: clue.page,
      opensAt: opensAt(clue.day),
      solvedBy: solvedBy.get(clue.day) || 0,
      answer: answerFor(hunt, clue, adminId), // for the admin's own numbers, to try it
    })),
    finished: finished.map((f) => ({ place: f.place, name: f.user?.name || 'Deleted member', username: f.user?.username || '', at: f.finishedAt, team: !f.ranked, certificate: f.user && hasCertificate(f) ? certificateCode(hunt, f.user._id) : null })),
  };
}

module.exports = {
  STARTS_AT, ENDS_AT, DAYS, GOLD_PLACES, opensAt, hintAt,
  getHunt, saveHunt, readClues, overview, hiddenHere, openClue, answer, adminView, certificate, medalOf,
  answerFor, piece, valuesFor, fill,
};
