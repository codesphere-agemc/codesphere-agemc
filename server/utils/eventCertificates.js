// Certificates for people who attended an event or took part in a competition.
// An admin issues them after checking the list; anyone with the code can check one.
const crypto = require('crypto');
const EventCertificate = require('../models/EventCertificate');
const User = require('../models/User');
const designs = require('./certificateDesign');
const { notify } = require('./notify');
const programs = require('./certificatePrograms');

const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE = /^EV-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/;
const NOT_FOUND = { status: 404, message: 'There is no certificate with that code.' };

function newCode() {
  const letters = Array.from(crypto.randomBytes(10), (byte) => LETTERS[byte % 32]).join('');
  return `EV-${letters.slice(0, 5)}-${letters.slice(5)}`;
}

const publicCertificate = (c) => ({
  code: c.code, source: c.source || 'event', name: c.name, award: c.award || '', team: c.team || '', title: c.title, category: c.category, date: c.date, endDate: c.endDate, hostName: c.hostName, issuedAt: c.createdAt,
});

const findByCode = (code) => {
  const wanted = String(code || '').trim().toUpperCase();
  return CODE.test(wanted) ? EventCertificate.findOne({ code: wanted }) : null;
};

/** For anyone with the link. A withdrawn one says so, and nothing else. */
async function read(code, viewer) {
  const found = await findByCode(code);
  if (!found) return NOT_FOUND;
  if (found.withdrawnAt) return { status: 410, message: 'This certificate was withdrawn by CodeSphere and is no longer valid.' };
  const design = await designs.read(found.event);
  return { ...publicCertificate(found), title: design?.title || found.title, design, mine: Boolean(viewer) && String(viewer._id) === String(found.user) };
}

async function listOf(userId) {
  const rows = await EventCertificate.find({ user: userId, withdrawnAt: null }).sort({ date: -1 }).lean();
  const titles = await designs.titles(rows.map((c) => c.event));
  return { certificates: rows.map((c) => ({ ...publicCertificate(c), title: titles.get(String(c.event)) || c.title })) };
}

async function listByUsername(username) {
  const user = await User.findOne({ username: String(username).toLowerCase() }).select('_id').lean();
  return user ? listOf(user._id) : { certificates: [] };
}

// ---------- admin ----------
// source is 'event' or 'result'; id is that event or results board.

const isWinner = (person) => Boolean(person.award) && person.award !== programs.PARTICIPANT;

async function listFor(program) {
  const { people } = program;
  const [issued, design] = await Promise.all([EventCertificate.find({ event: program.id }).sort({ name: 1 }).lean(), designs.read(program.id)]);
  const now = new Map(people.map((p) => [p.user, p]));
  const have = new Set(issued.map((c) => String(c.user)));
  const waiting = people.filter((p) => !have.has(p.user));
  const [first] = people;
  return {
    event: { id: program.id, title: program.title, category: program.category, date: program.date, endDate: program.endDate, hostName: program.hostName },
    source: program.source,
    over: program.over,
    attended: people.length,
    waiting: waiting.length,
    waitingWinners: waiting.filter(isWinner).length,
    unlinked: program.unlinked,
    example: { name: first?.name || 'Your Name', award: first?.award || '', team: first?.team || '' },
    design,
    previousDesign: design ? null : await designs.previous(program.id),
    certificates: issued.map((c) => {
      const person = now.get(String(c.user));
      return {
        code: c.code,
        name: c.name,
        award: c.award || '',
        team: c.team || '',
        issuedAt: c.createdAt,
        withdrawn: Boolean(c.withdrawnAt),
        attended: Boolean(person),
        // Set when the results changed after this was issued.
        awardNow: person && person.award !== (c.award || '') ? person.award : null,
      };
    }),
  };
}

/** What an admin sees: how many can be issued, and every one issued so far. */
async function adminList(source, id) {
  const program = await programs.load(source, id);
  return program.status ? program : listFor(program);
}

/** One for everyone who has none yet, or only for the winners. Safe to press twice. */
async function issue(source, id, adminId, { winnersOnly } = {}) {
  const program = await programs.load(source, id);
  if (program.status) return program;
  if (!program.over) return { status: 409, message: program.notYet };

  const have = new Set((await EventCertificate.distinct('user', { event: program.id })).map(String));
  const people = program.people.filter((p) => !have.has(p.user) && (winnersOnly !== true || isWinner(p)));
  const made = await Promise.all(people.map((p) => EventCertificate.create({
    code: newCode(),
    source,
    event: program.id,
    user: p.user,
    name: String(p.name || '').trim().slice(0, 100) || 'CodeSphere member',
    award: p.award,
    team: p.team,
    title: program.title,
    category: program.category,
    date: program.date,
    endDate: program.endDate,
    hostName: program.hostName,
    issuedBy: adminId,
  }).catch((error) => (error.code === 11000 ? null : Promise.reject(error))))); // two admins at once
  const issued = made.filter(Boolean);
  await Promise.all(issued.map((c) => notify(c.user, {
    type: 'certificate',
    title: 'Your certificate is ready',
    body: `${isWinner(c) ? `${c.award}, ${c.title}.` : `Thank you for ${source === 'event' ? 'coming to' : 'taking part in'} ${c.title}.`} Download it or share the link.`,
    link: `/certificate/${c.code}`,
  })));
  return { issued: issued.length, ...(await listFor(program)) };
}

const oneLine = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : null);

/** Corrects the name or the award, withdraws a certificate, or gives it back. */
async function change(source, code, { name, award, withdrawn }, adminId) {
  const found = await findByCode(code);
  if (!found || found.source !== source) return NOT_FOUND;
  if (name !== undefined) {
    const clean = oneLine(name);
    if (!clean || clean.length > 100) return { status: 400, message: 'Write a name of up to 100 characters.' };
    found.name = clean;
  }
  if (award !== undefined) {
    const clean = oneLine(award);
    if (clean === null || clean.length > 80) return { status: 400, message: 'Write an award of up to 80 characters.' };
    found.award = clean || (source === 'result' ? programs.PARTICIPANT : '');
  }
  if (withdrawn !== undefined) {
    if (typeof withdrawn !== 'boolean') return { status: 400, message: 'Send withdrawn as true or false.' };
    found.withdrawnAt = withdrawn ? new Date() : null;
  }
  found.changedBy = adminId;
  await found.save();
  const list = await adminList(source, found.event);
  return list.status ? { ok: true } : list; // the event itself may be gone
}

async function saveDesign(source, id, body, adminId) {
  const program = await programs.load(source, id);
  if (program.status) return program;
  const { error } = await designs.save(program.id, body, adminId);
  return error ? { status: 400, message: error } : listFor(program);
}

module.exports = { adminList, change, issue, listByUsername, listOf, read, saveDesign };
