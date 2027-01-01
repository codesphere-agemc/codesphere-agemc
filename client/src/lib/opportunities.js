import { formatDate } from './time';

export const FIELDS = { AI: 'AI', CSE: 'CSE (computer science)', ECE: 'ECE (electronics)', EE: 'EE (electrical)' };

const DAY = 86400000;
const plain = (text) => String(text || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Every word typed has to be somewhere in the text.
const matches = (q, parts) => {
  const text = plain(parts.flat().join(' '));
  return plain(q).split(/\s+/).every((word) => text.includes(word));
};

const time = (date) => (date ? new Date(date).getTime() : 0);
const newest = (a, b) => time(b.postedAt || b.firstSeenAt) - time(a.postedAt || a.firstSeenAt);
// Without a deadline to compare: official programmes, then India, then remote.
const reach = (x) => (x.kind === 'programme' ? 0 : x.india ? 1 : x.remote ? 2 : 3);
const byDeadline = (a, b) => (time(a.deadline) || Infinity) - (time(b.deadline) || Infinity) || reach(a) - reach(b) || newest(a, b);

export function findInternships(items, { q, field, place, remote, sort }) {
  return items
    .filter((x) => (!field || x.fields.includes(field))
      && (!place || x.india === (place === 'india'))
      && (!remote || x.remote === (remote === 'yes'))
      && matches(q, [x.title, x.organisation, x.location, x.fields, x.remote ? 'remote' : '']))
    .sort(sort === 'newest' ? newest : byDeadline);
}

export function findProfessors(items, { q, field, university }) {
  return items
    .filter((x) => (!field || x.field === field)
      && (!university || x.university === university)
      && matches(q, [x.name, x.title, x.university, x.department, x.field, x.interests]))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// A deadline is a calendar day on the official page, so it isn't moved to the
// visitor's time zone: count from the visitor's own date to that day. Just after
// that day the site may still be open, because its time zone isn't known.
export function deadlineDay(deadline, now) {
  if (!deadline) return null;
  const day = new Date(deadline).toISOString().slice(0, 10);
  const today = new Date(now);
  const days = (Date.parse(day) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / DAY;
  let left = `${days} day${days === 1 ? '' : 's'} left`;
  if (days === 0) left = 'last day';
  if (days < 0) left = 'check if still open';
  return { date: formatDate(`${day}T12:00:00`), left, soon: days < 7 };
}
