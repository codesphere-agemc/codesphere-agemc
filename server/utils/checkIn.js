// QR check-in at events.
//
// - The organiser's screen shows a QR code that changes every 30 seconds, so a
//   photo of it sent to someone at home soon stops working.
// - Opening the link swaps the code for a pass that lasts 15 minutes: long
//   enough to sign in or create an account at the door.
// - Codes and passes are made from the server's secret, so nothing is saved.
// - Someone who never registered is registered as a walk-in.
// - An organiser's own mark always beats a scan.
const crypto = require('crypto');
const Attendance = require('../models/Attendance');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const { syncBadgesQuietly } = require('./badges');
const { checkInOpensAt, checkInClosesAt } = require('./eventTimes');

const STEP_MS = 30 * 1000;
const PASS_MS = 15 * 60 * 1000;
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const FIELDS = 'title slug category date endDate venue mode status';

const sign = (text) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`check-in:${text}`).digest();
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

const codeAt = (eventId, step) => Array.from(sign(`code:${eventId}:${step}`).subarray(0, 10), (byte) => LETTERS[byte % 32]).join('');

function isCurrentCode(eventId, code, now) {
  const step = Math.floor(now / STEP_MS);
  const given = String(code || '').toUpperCase();
  // The one before still works: it may have been scanned as the screen changed.
  return [step, step - 1].some((s) => same(given, codeAt(eventId, s)));
}

function makePass(eventId, now) {
  const until = (now + PASS_MS).toString(36);
  return `${until}.${sign(`pass:${eventId}:${until}`).toString('hex').slice(0, 32)}`;
}

function isGoodPass(eventId, pass, now) {
  const [until, seal] = String(pass || '').split('.');
  return Boolean(seal) && same(seal, sign(`pass:${eventId}:${until}`).toString('hex').slice(0, 32)) && parseInt(until, 36) > now;
}

const publicEvent = (event) => ({
  id: String(event._id), title: event.title, slug: event.slug || '', category: event.category, date: event.date, endDate: event.endDate, venue: event.venue, mode: event.mode,
});

function stateOf(event, now) {
  if (event.status !== 'published') return 'draft';
  if (now < checkInOpensAt(event)) return 'early';
  return now < checkInClosesAt(event) ? 'open' : 'closed';
}

const CLOSED = {
  draft: 'This event is not published yet.',
  early: 'Check-in opens 30 minutes before the event starts.',
  closed: 'Check-in for this event has closed. If you were there, ask an organiser to mark you present.',
};

async function openEvent(id, now) {
  const event = await Event.findById(id).select(FIELDS).lean();
  if (!event) return { error: { status: 404, message: 'This event could not be found.' } };
  const state = stateOf(event, now);
  if (state !== 'open') return { error: { status: 409, reason: state, message: CLOSED[state] } };
  return { event };
}

/** Swaps the code from the screen for a pass. No sign-in needed yet. */
async function scan(id, code, now = Date.now()) {
  const { event, error } = await openEvent(id, now);
  if (error) return error;
  if (!isCurrentCode(id, code, now)) return { status: 410, reason: 'expired', message: 'That code has expired. Scan the one on the screen now.' };
  return { pass: makePass(id, now), event: publicEvent(event) };
}

// Upserts can race when someone taps twice: the second try finds the first.
const twice = (work) => work().catch((error) => (error.code === 11000 ? work() : Promise.reject(error)));

/** Marks a member present, and registers them first if they never did. */
async function checkIn(id, user, pass, now = Date.now()) {
  const { event, error } = await openEvent(id, now);
  if (error) return error;
  if (!isGoodPass(id, pass, now)) return { status: 410, reason: 'expired', message: 'Your scan has expired. Scan the code on the screen again.' };

  const who = { event: event._id, user: user._id };
  const marked = await Attendance.findOne(who).lean();
  if (marked?.status === 'absent') return { status: 409, reason: 'marked-absent', message: 'An organiser marked you absent. Please talk to them at the desk.' };

  // Only changes someone who isn't registered now: new, or cancelled earlier.
  const registered = await Registration.exists({ ...who, status: 'registered' });
  if (!registered) {
    await twice(() => Registration.updateOne(who, { $set: { status: 'registered', registeredAt: new Date(now), cancelledAt: null, walkIn: true } }, { upsert: true }));
  }
  const record = marked || await twice(() => Attendance.findOneAndUpdate(
    who,
    { $setOnInsert: { status: 'present', via: 'qr', markedBy: user._id, markedAt: new Date(now) } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean());
  if (!marked) syncBadgesQuietly(user._id); // not awaited: a queue is waiting at the door
  return { event: publicEvent(event), at: record.markedAt, walkIn: !registered };
}

/** What the organiser's screen shows. */
async function screen(id, now = Date.now()) {
  const event = await Event.findById(id).select(FIELDS).lean();
  if (!event) return { status: 404, message: 'Event not found.' };
  const [rows, present] = await Promise.all([
    Registration.find({ event: id, status: 'registered' }).select('user walkIn').lean(),
    Attendance.distinct('user', { event: id, status: 'present' }),
  ]);
  const here = new Set(present.map(String));
  const state = stateOf(event, now);
  return {
    event: publicEvent(event),
    state,
    opensAt: new Date(checkInOpensAt(event)),
    closesAt: new Date(checkInClosesAt(event)),
    ...(state === 'open' ? { code: codeAt(id, Math.floor(now / STEP_MS)), refreshIn: STEP_MS - (now % STEP_MS) } : {}),
    registered: rows.filter((r) => !r.walkIn).length,
    registeredHere: rows.filter((r) => !r.walkIn && here.has(String(r.user))).length,
    walkIns: rows.filter((r) => r.walkIn && here.has(String(r.user))).length,
    present: rows.filter((r) => here.has(String(r.user))).length,
  };
}

module.exports = { scan, checkIn, screen };
