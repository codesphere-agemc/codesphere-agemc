// Certificates for people who attended an event. An admin issues them after
// checking the attendance list; anyone with the code can check one.
const crypto = require('crypto');
const Attendance = require('../models/Attendance');
const Event = require('../models/Event');
const EventCertificate = require('../models/EventCertificate');
const User = require('../models/User');
const { notify } = require('./notify');

const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE = /^EV-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/;
const NOT_FOUND = { status: 404, message: 'There is no certificate with that code.' };

function newCode() {
  const letters = Array.from(crypto.randomBytes(10), (byte) => LETTERS[byte % 32]).join('');
  return `EV-${letters.slice(0, 5)}-${letters.slice(5)}`;
}

const publicCertificate = (c) => ({
  code: c.code, name: c.name, title: c.title, category: c.category, date: c.date, endDate: c.endDate, hostName: c.hostName, issuedAt: c.createdAt,
});

const findByCode = (code) => {
  const wanted = String(code || '').trim().toUpperCase();
  return CODE.test(wanted) ? EventCertificate.findOne({ code: wanted }) : null;
};

/** For anyone with the link. A withdrawn one says so, and nothing else. */
async function read(code) {
  const found = await findByCode(code);
  if (!found) return NOT_FOUND;
  if (found.withdrawnAt) return { status: 410, message: 'This certificate was withdrawn by CodeSphere and is no longer valid.' };
  return publicCertificate(found);
}

const listOf = async (userId) => ({
  certificates: (await EventCertificate.find({ user: userId, withdrawnAt: null }).sort({ date: -1 }).lean()).map(publicCertificate),
});

async function listByUsername(username) {
  const user = await User.findOne({ username: String(username).toLowerCase() }).select('_id').lean();
  return user ? listOf(user._id) : { certificates: [] };
}

// ---------- admin ----------

async function attendeesOf(eventId) {
  const ids = await Attendance.distinct('user', { event: eventId, status: 'present' });
  return User.find({ _id: { $in: ids } }).select('name').lean();
}

/** What an admin sees: how many can be issued, and every one issued so far. */
async function adminList(eventId) {
  const event = await Event.findById(eventId).select('title date endDate status').lean();
  if (!event) return { status: 404, message: 'Event not found.' };
  const [attendees, issued] = await Promise.all([
    attendeesOf(eventId),
    EventCertificate.find({ event: eventId }).sort({ name: 1 }).lean(),
  ]);
  const here = new Set(attendees.map((u) => String(u._id)));
  const have = new Set(issued.map((c) => String(c.user)));
  return {
    event: { id: String(event._id), title: event.title, date: event.date, endDate: event.endDate },
    over: event.status === 'published' && new Date(event.endDate || event.date).getTime() <= Date.now(),
    attended: here.size,
    waiting: attendees.filter((u) => !have.has(String(u._id))).length,
    certificates: issued.map((c) => ({ code: c.code, name: c.name, issuedAt: c.createdAt, withdrawn: Boolean(c.withdrawnAt), attended: here.has(String(c.user)) })),
  };
}

/** One for everyone marked present who has none yet. Safe to press twice. */
async function issue(eventId, adminId) {
  const event = await Event.findById(eventId).select('title category date endDate status origin hostName').lean();
  if (!event) return { status: 404, message: 'Event not found.' };
  if (event.status !== 'published' || new Date(event.endDate || event.date).getTime() > Date.now()) return { status: 409, message: 'Certificates can be issued once the event is over.' };

  const have = new Set((await EventCertificate.distinct('user', { event: eventId })).map(String));
  const people = (await attendeesOf(eventId)).filter((u) => !have.has(String(u._id)));
  const made = await Promise.all(people.map((user) => EventCertificate.create({
    code: newCode(),
    event: event._id,
    user: user._id,
    name: String(user.name || '').trim().slice(0, 100) || 'CodeSphere member',
    title: event.title,
    category: event.category,
    date: event.date,
    endDate: event.endDate,
    hostName: event.origin === 'community' ? event.hostName : '',
    issuedBy: adminId,
  }).catch((error) => (error.code === 11000 ? null : Promise.reject(error))))); // two admins at once
  const issued = made.filter(Boolean);
  await Promise.all(issued.map((c) => notify(c.user, {
    type: 'certificate',
    title: 'Your certificate is ready',
    body: `Thank you for coming to ${event.title}. Download it or share the link.`,
    link: `/certificate/${c.code}`,
  })));
  return { issued: issued.length, ...(await adminList(eventId)) };
}

/** Corrects the name, withdraws a certificate, or gives it back. */
async function change(code, { name, withdrawn }, adminId) {
  const found = await findByCode(code);
  if (!found) return NOT_FOUND;
  if (name !== undefined) {
    const clean = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
    if (!clean || clean.length > 100) return { status: 400, message: 'Write a name of up to 100 characters.' };
    found.name = clean;
  }
  if (withdrawn !== undefined) {
    if (typeof withdrawn !== 'boolean') return { status: 400, message: 'Send withdrawn as true or false.' };
    found.withdrawnAt = withdrawn ? new Date() : null;
  }
  found.changedBy = adminId;
  await found.save();
  return adminList(found.event).then((list) => (list.status ? { ok: true } : list));
}

module.exports = { adminList, change, issue, listByUsername, listOf, read };
