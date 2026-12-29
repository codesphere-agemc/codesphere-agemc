// The time capsule (/capsule): a private letter to yourself that stays locked
// until 31 December 2027, and a short public wish that floats up as a lantern.
//
// - Off until an admin turns it on (/admin/new-year). Admins can look earlier.
// - Nobody can read a letter before the capsule opens, not even its writer.
//   Admins see how many letters there are and nothing else. A member can always
//   throw their own letter away, and write another while writing is open.
// - Wishes show straight away with a first name. Admins can take one down.
// - Once the capsule opens, letters go back to their writers even if the page
//   has been turned off since.
const SiteSetting = require('../models/SiteSetting');
const User = require('../models/User');
const { CapsuleLetter, Wish } = require('../models/Capsule');
const { displayName } = require('./launch');
const { notify } = require('./notify');

const KEY = 'timeCapsule';
const CLOSES_AT = new Date('2027-01-07T00:00:00+05:30'); // writing ends with 6 January
const OPENS_AT = new Date('2027-12-31T00:00:00+05:30');
const STOPS_AT = new Date('2028-01-15T00:00:00+05:30'); // the last day anyone is told again
const LETTER_MAX = 5000;
const WISH_MAX = 80;
const SHOWN = 300; // the newest lanterns
const CONFIG_MS = 10 * 1000;
const WISHES_MS = 5 * 1000;
const CHECK_MS = 30 * 60 * 1000;
const MORNING_MS = 8 * 60 * 60 * 1000; // told at 8 AM, not at midnight
const EMAIL_TRIES = 3;

const writing = () => Date.now() < CLOSES_AT.getTime();
const opened = () => Date.now() >= OPENS_AT.getTime();
const isMember = (user) => user?.role === 'user';
const problem = (status, message) => Object.assign(new Error(message), { status });

// ---------- on or off ----------

let config = null; // { at, enabled }

async function isEnabled() {
  if (!config || Date.now() - config.at > CONFIG_MS) {
    const doc = await SiteSetting.findOne({ key: KEY }).lean();
    config = { at: Date.now(), enabled: doc?.value?.enabled === true };
  }
  return config.enabled;
}

async function setEnabled(enabled, adminId) {
  await SiteSetting.findOneAndUpdate({ key: KEY }, { $set: { value: { enabled }, updatedBy: adminId } }, { upsert: true });
  config = { at: Date.now(), enabled };
}

// ---------- what they wrote ----------

// Invisible characters can turn the text around it backwards. The two joiners
// stay: Bengali, Hindi and emoji need them.
const visible = (text) => String(text).normalize('NFC').replace(/(?![\u200c\u200d])\p{Cf}/gu, '').replace(/(?![\n\t])\p{Cc}/gu, '');

function cleanLetter(value) {
  if (typeof value !== 'string') throw problem(400, 'Write your letter first.');
  const text = visible(value.replace(/\r\n?/g, '\n')).trim();
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(text)) throw problem(400, 'Write your letter first.');
  if (text.length > LETTER_MAX) throw problem(400, `That letter is too long. Keep it under ${LETTER_MAX.toLocaleString('en-IN')} characters.`);
  return text;
}

// Anyone on the internet can read a wish, so nothing that leads to a person.
const CONTACT = /https?:|www\.|\S@\S|(?:\p{Nd}[\s().-]*){10,}|\w\.(?:com|org|net|io|dev|xyz|gg|ly|co\.in|ac\.in)\b/iu;

function cleanWish(value) {
  if (typeof value !== 'string') throw problem(400, 'Write your wish first.');
  const text = visible(value).replace(/\s+/g, ' ').trim();
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(text)) throw problem(400, 'Write your wish first.');
  if (text.length > WISH_MAX) throw problem(400, `Keep your wish to ${WISH_MAX} characters, so it fits on the lantern.`);
  if (CONTACT.test(text)) throw problem(400, 'Leave out links, email addresses and phone numbers. Everyone can read a wish.');
  return text;
}

// ---------- the page ----------

let sky = null; // { at, wishes, total }

async function wishes() {
  if (sky && Date.now() - sky.at < WISHES_MS) return sky;
  const [list, total] = await Promise.all([
    Wish.find({ removedAt: null }).sort({ createdAt: -1 }).limit(SHOWN).select('name text').lean(),
    Wish.countDocuments({ removedAt: null }),
  ]);
  sky = { at: Date.now(), total, wishes: list.map((w) => ({ id: String(w._id), name: w.name, text: w.text })) };
  return sky;
}

async function mine(user) {
  if (!isMember(user)) return null;
  const [letter, wish] = await Promise.all([
    // The words are fetched only once they may be read.
    CapsuleLetter.findOne({ user: user._id }).select(opened() ? '+text' : 'sealedAt').lean(),
    Wish.findOne({ user: user._id }).lean(),
  ]);
  if (letter && opened() && !letter.openedAt) await CapsuleLetter.updateOne({ _id: letter._id, openedAt: null }, { $set: { openedAt: new Date() } });
  return {
    name: user.name,
    lantern: displayName(user.name), // the name on their lantern
    letter: letter ? { sealedAt: letter.sealedAt.getTime(), ...(opened() ? { text: letter.text } : {}) } : null,
    wish: wish ? { id: String(wish._id), name: wish.name, text: wish.text, removed: Boolean(wish.removedAt) } : null,
  };
}

/** Everything /capsule shows, or { open: false }. */
async function capsule(user, isAdmin) {
  const enabled = await isEnabled();
  const own = await mine(user);
  const base = { now: Date.now(), closesAt: CLOSES_AT.getTime(), opensAt: OPENS_AT.getTime(), letterMax: LETTER_MAX, wishMax: WISH_MAX, mine: own };
  if (enabled || isAdmin) {
    const { wishes: list, total } = await wishes();
    return { open: true, enabled, writing: writing(), wishes: list, total, ...base };
  }
  // Turned off, but their letter is still theirs.
  if (own?.letter && !writing()) return { open: true, enabled: true, writing: false, wishes: [], total: 0, ...base };
  return { open: false };
}

async function mayWrite(user) {
  if (!isMember(user)) throw problem(403, 'Sign in with a member account to write.');
  if (!(await isEnabled()) && !user.staffRoles?.includes('admin')) throw problem(404, 'The time capsule isn’t open.');
  if (!writing()) throw problem(403, 'Writing closed on 6 January.');
}

const once = (message) => (error) => { throw error.code === 11000 ? problem(409, message) : error; };

async function sealLetter(user, value) {
  await mayWrite(user);
  const text = cleanLetter(value);
  await CapsuleLetter.create({ user: user._id, text, sealedAt: new Date() }).catch(once('You have already sealed a letter.'));
  return mine(user);
}

async function discardLetter(user) {
  await CapsuleLetter.deleteOne({ user: user._id });
  return mine(user);
}

async function sendWish(user, value) {
  await mayWrite(user);
  const text = cleanWish(value);
  await Wish.create({ user: user._id, name: displayName(user.name), text }).catch(once('You have already sent a lantern.'));
  sky = null;
  return mine(user);
}

async function takeBackWish(user) {
  // One that an admin took down stays, or it could be sent again.
  await Wish.deleteOne({ user: user._id, removedAt: null });
  sky = null;
  return mine(user);
}

/** When an account is deleted. */
async function forget(userId) {
  await Promise.all([CapsuleLetter.deleteMany({ user: userId }), Wish.deleteMany({ user: userId })]);
  sky = null;
}

// ---------- admin ----------

async function adminView() {
  const [enabled, letters, list] = await Promise.all([
    isEnabled(),
    CapsuleLetter.countDocuments(),
    Wish.find().sort({ createdAt: -1 }).limit(1000).populate('user', 'name username').lean(),
  ]);
  return {
    enabled,
    letters,
    wishes: list.map((w) => ({
      id: String(w._id), text: w.text, name: w.user?.name || w.name, username: w.user?.username || '', at: w.createdAt, removed: Boolean(w.removedAt),
    })),
  };
}

async function setRemoved(id, removed) {
  const wish = await Wish.findByIdAndUpdate(id, { $set: { removedAt: removed ? new Date() : null } });
  sky = null;
  return Boolean(wish);
}

// ---------- 31 December 2027 ----------

const live = () => Boolean(process.env.RENDER) || process.env.NODE_ENV === 'production';

// Tells everyone whose letter is waiting: once in the app, and once by email,
// because some will not have opened the site for months. The email has a link,
// not the letter. Emails follow the daily limit, so they can take a few days.
async function giveBack(now = new Date()) {
  const result = { told: 0, emailed: 0 };
  if (now.getTime() < OPENS_AT.getTime() + MORNING_MS || now >= STOPS_AT) return result;

  const waiting = await CapsuleLetter.find({ toldAt: null }).select('user').limit(500).lean();
  for (const letter of waiting) {
    // Claimed first, so two servers never tell anyone twice.
    const claimed = await CapsuleLetter.updateOne({ _id: letter._id, toldAt: null }, { $set: { toldAt: now } });
    if (!claimed.modifiedCount) continue;
    await notify(letter.user, { type: 'time-capsule', title: 'Your letter is open', body: 'You wrote it to yourself at New Year. It has waited all of 2027.', link: '/capsule' });
    result.told += 1;
  }

  if (!process.env.BREVO_API_KEY) return result;
  const { sendEmail, emailQuota } = require('./mailer');
  const { renderEmail, siteUrl } = require('./emailTemplates');
  const { bulkLeft } = await emailQuota({ fresh: true });
  if (bulkLeft < 1) return result;
  const unread = await CapsuleLetter.find({ emailedAt: null, openedAt: null, emailTries: { $lt: EMAIL_TRIES } }).select('user').limit(Math.min(bulkLeft, 100)).lean();
  for (const letter of unread) {
    const claimed = await CapsuleLetter.updateOne({ _id: letter._id, emailedAt: null }, { $set: { emailedAt: now }, $inc: { emailTries: 1 } });
    if (!claimed.modifiedCount) continue;
    const user = await User.findById(letter.user).select('name email').lean();
    if (!user?.email) continue;
    try {
      await sendEmail({
        sender: { name: process.env.BREVO_SENDER_NAME || 'CodeSphere', email: process.env.BREVO_SENDER_EMAIL },
        to: [{ email: user.email, name: user.name }],
        subject: 'The letter you wrote to yourself is open',
        htmlContent: renderEmail({
          preheader: 'It has been locked since New Year.',
          eyebrow: 'Time capsule',
          title: `${displayName(user.name)}, your letter is open`,
          intro: 'At New Year you wrote a letter to yourself on CodeSphere and locked it until 31 December 2027. That is today. Sign in to read it. Nobody else has seen it on the site.',
          ctaLabel: 'Read my letter',
          ctaUrl: `${siteUrl()}/capsule`,
          footerNote: 'You are getting this once, because you sealed a letter.',
        }),
      }, { kind: 'reminders' });
      result.emailed += 1;
    } catch {
      await CapsuleLetter.updateOne({ _id: letter._id }, { $set: { emailedAt: null } }); // again later, three times at most
    }
  }
  return result;
}

function startCapsule() {
  if (!live()) return;
  const run = () => giveBack()
    .then(({ told, emailed }) => { if (told || emailed) console.log(`Time capsule: told ${told}, emailed ${emailed}.`); })
    .catch((error) => console.error('Time capsule error:', error.message));
  setTimeout(run, 90 * 1000).unref();
  setInterval(run, CHECK_MS).unref();
}

module.exports = {
  isEnabled, setEnabled, writing, capsule, sealLetter, discardLetter, sendWish, takeBackWish, forget, adminView, setRemoved, giveBack, startCapsule, CLOSES_AT, OPENS_AT,
};
