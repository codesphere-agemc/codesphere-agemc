// What certificates can be given for: an event (everyone marked present) or a
// published results board (everyone on it, with their award).
const Attendance = require('../models/Attendance');
const Event = require('../models/Event');
const Result = require('../models/Result');
const User = require('../models/User');

const PARTICIPANT = 'Participant';
const KINDS = { hackathon: 'Hackathon', interview: 'Interview', contest: 'Coding contest', quiz: 'Quiz', assessment: 'Assessment', event: 'Competition', other: 'Program' };
const PLACES = { 1: '1st place', 2: '2nd place', 3: '3rd place' };
const STATUS = { selected: 'Selected', qualified: 'Qualified', shortlisted: 'Shortlisted' };

// What the certificate says someone did. Certificates are public, so a board
// with private marks gives away only what the organiser wrote as an award.
function awardOf(entry, board) {
  if (entry.award) return entry.award;
  if (entry.status === 'winner') return 'Winner';
  if (entry.status === 'runner-up') return 'Runner-up';
  if (board.visibility === 'private') return PARTICIPANT;
  if (board.category !== 'interview' && entry.total > 0 && PLACES[entry.rank]) return PLACES[entry.rank];
  return STATUS[entry.status] || PARTICIPANT;
}

const withNames = async (people) => {
  const users = await User.find({ _id: { $in: people.map((p) => p.user) } }).select('name').lean();
  const names = new Map(users.map((u) => [String(u._id), u.name]));
  return people.filter((p) => names.has(p.user)).map((p) => ({ ...p, name: names.get(p.user) }));
};

async function event(id) {
  const e = await Event.findById(id).select('title category date endDate status origin hostName').lean();
  if (!e) return { status: 404, message: 'Event not found.' };
  const ids = await Attendance.distinct('user', { event: id, status: 'present' });
  return {
    source: 'event',
    id: String(e._id),
    title: e.title,
    category: e.category,
    date: e.date,
    endDate: e.endDate,
    hostName: e.origin === 'community' ? e.hostName : '',
    over: e.status === 'published' && new Date(e.endDate || e.date).getTime() <= Date.now(),
    notYet: 'Certificates can be issued once the event is over.',
    people: await withNames(ids.map((user) => ({ user: String(user), award: '', team: '' }))),
    unlinked: 0,
  };
}

async function result(id) {
  const r = await Result.findById(id).lean();
  if (!r) return { status: 404, message: 'Result not found.' };
  const entries = r.entries
    .filter((e) => !['absent', 'disqualified'].includes(e.status))
    .sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
  const people = new Map(); // someone listed twice gets one, for their best rank
  entries.forEach((e) => {
    const team = e.members?.length || e.users?.length > 1 ? e.name : '';
    (e.users || []).forEach((user) => {
      if (!people.has(String(user))) people.set(String(user), { user: String(user), award: awardOf(e, r), team });
    });
  });
  return {
    source: 'result',
    id: String(r._id),
    title: r.title.replace(/[\s:,-]*\bresults?$/i, '') || r.title, // "Winter Build: Results"
    category: KINDS[r.category] || KINDS.other,
    date: r.heldOn || r.publishedAt || r.createdAt,
    endDate: null,
    hostName: r.organization && r.organization !== 'CodeSphere' ? r.organization : '',
    over: r.status === 'published',
    notYet: 'Certificates can be issued once the results are published.',
    people: await withNames([...people.values()]),
    unlinked: entries.filter((e) => !e.users?.length).length,
  };
}

const LOAD = { event, result };
module.exports = { load: (source, id) => LOAD[source](id), PARTICIPANT };
