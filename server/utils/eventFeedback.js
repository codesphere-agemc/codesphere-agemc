// Feedback after an event: a rating and two questions, once per attendee, for a
// week. Admins see the answers without names.
//
// Attendees are told when the event ends, or as soon as they are marked present
// if that happens later. Not at night, on the live server only, and with the
// same switch as the other reminders (DAILY_PRACTICE_NOTIFICATIONS=off).
const crypto = require('crypto');
const Attendance = require('../models/Attendance');
const Event = require('../models/Event');
const EventFeedback = require('../models/EventFeedback');
const { startOf } = require('./eventTimes');
const { notify } = require('./notify');
const { enabled } = require('./practiceReminders');

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const OPEN_MS = 7 * DAY_MS;
const ASK_MS = 5 * DAY_MS; // someone marked present later than this isn't asked any more
const CHECK_MS = 5 * 60 * 1000;
const FROM_HOUR = 8;
const TO_HOUR = 22;
const MAX_TEXT = 1000;

// Without an end time, two hours is a fair guess for asking.
const overAt = (event) => {
  const end = event.endDate ? new Date(event.endDate).getTime() : 0;
  return end > startOf(event) ? end : startOf(event) + 2 * HOUR_MS;
};
const closesAt = (event) => overAt(event) + OPEN_MS;

function stateOf(event, now) {
  if (now < overAt(event)) return 'early';
  return now < closesAt(event) ? 'open' : 'closed';
}

const findEvent = (id) => Event.findOne({ _id: id, status: 'published' }).select('title slug date endDate').lean();

/** What the form shows a member. */
async function overview(id, user, now = Date.now()) {
  const event = await findEvent(id);
  if (!event) return { status: 404, message: 'This event could not be found.' };
  const [attended, done] = await Promise.all([
    Attendance.exists({ event: id, user: user._id, status: 'present' }),
    EventFeedback.exists({ event: id, user: user._id }),
  ]);
  return {
    event: { id: String(event._id), title: event.title, slug: event.slug || '', date: event.date },
    state: stateOf(event, now),
    closesAt: new Date(closesAt(event)),
    attended: Boolean(attended),
    done: Boolean(done),
  };
}

const clean = (value) => (typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '');

async function save(id, user, body, now = Date.now()) {
  const found = await overview(id, user, now);
  if (found.status) return found;
  if (!found.attended) return { status: 403, message: 'Feedback is for people who were marked present at this event.' };
  if (found.state === 'early') return { status: 409, message: 'You can send feedback once the event is over.' };
  if (found.state === 'closed') return { status: 409, message: 'Feedback for this event has closed.' };
  if (found.done) return { status: 409, message: 'You already sent feedback for this event. Thank you!' };
  const { rating } = body;
  const useful = clean(body.useful);
  const change = clean(body.change);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { status: 400, message: 'Choose a rating from 1 to 5.' };
  if (useful.length > MAX_TEXT || change.length > MAX_TEXT) return { status: 400, message: `Keep each answer under ${MAX_TEXT} characters.` };
  try {
    await EventFeedback.create({ event: id, user: user._id, rating, useful, change });
  } catch (error) {
    if (error.code !== 11000) throw error; // tapped twice: the first one counts
  }
  return { status: 201, done: true };
}

// The order would otherwise show who answered first.
const shuffled = (list) => list.map((value) => [crypto.randomInt(2 ** 32), value]).sort((a, b) => a[0] - b[0]).map(([, value]) => value);

/** For admins: numbers and comments, never who, when, or which rating a comment came with. */
async function summary(id) {
  const [rows, attended] = await Promise.all([
    EventFeedback.find({ event: id }).select('rating useful change').lean(),
    Attendance.countDocuments({ event: id, status: 'present' }),
  ]);
  return {
    attended,
    count: rows.length,
    average: rows.length ? Math.round((rows.reduce((sum, r) => sum + r.rating, 0) / rows.length) * 10) / 10 : null,
    ratings: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: rows.filter((r) => r.rating === stars).length })),
    useful: shuffled(rows.map((r) => r.useful).filter(Boolean)),
    change: shuffled(rows.map((r) => r.change).filter(Boolean)),
  };
}

/** Which of these events a member can still send feedback for (ids as strings). */
async function waitingFor(userId, events, now = Date.now()) {
  const open = events.filter((event) => event.status === 'published' && stateOf(event, now) === 'open').map((event) => event._id);
  if (!open.length) return new Set();
  const [attended, done] = await Promise.all([
    Attendance.distinct('event', { user: userId, event: { $in: open }, status: 'present' }),
    EventFeedback.distinct('event', { user: userId, event: { $in: open } }),
  ]);
  const sent = new Set(done.map(String));
  return new Set(attended.map(String).filter((id) => !sent.has(id)));
}

// ---------- asking for it ----------

const hourInIndia = (now) => new Date(now + 5.5 * HOUR_MS).getUTCHours();

async function tick(now = Date.now()) {
  if (!enabled() || hourInIndia(now) < FROM_HOUR || hourInIndia(now) >= TO_HOUR) return 0;
  const since = new Date(now - ASK_MS);
  const recent = await Event.find({ status: 'published', date: { $lte: new Date(now) }, $or: [{ endDate: { $gte: since } }, { date: { $gte: new Date(since - DAY_MS) } }] })
    .select('title date endDate').lean();
  const due = recent.filter((event) => overAt(event) <= now && overAt(event) >= since.getTime());
  let told = 0;
  for (const event of due) {
    // Claimed first, so a restart or a second server never asks twice.
    const claim = crypto.randomUUID();
    await Attendance.updateMany({ event: event._id, status: 'present', feedbackAsk: null }, { $set: { feedbackAsk: claim } }); // eslint-disable-line no-await-in-loop
    const asked = await Attendance.distinct('user', { event: event._id, feedbackAsk: claim }); // eslint-disable-line no-await-in-loop
    const answered = new Set((await EventFeedback.distinct('user', { event: event._id })).map(String)); // eslint-disable-line no-await-in-loop
    const people = asked.filter((id) => !answered.has(String(id)));
    if (people.length) {
      await notify(people, { type: 'event-feedback', title: `How was ${event.title}?`, body: 'Three quick questions. The organisers see your answers without your name.', link: `/feedback/${event._id}` }); // eslint-disable-line no-await-in-loop
      told += people.length;
    }
  }
  return told;
}

function startEventFeedback() {
  if (!enabled()) return;
  const run = () => tick().catch((error) => console.error('Event feedback error:', error.message));
  setTimeout(run, 45 * 1000).unref();
  setInterval(run, CHECK_MS).unref();
}

module.exports = { overview, save, startEventFeedback, summary, tick, waitingFor };
