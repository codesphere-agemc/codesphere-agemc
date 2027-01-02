// Searches, filters, sorts and pages the two lists, so a phone downloads 24
// cards at a time and not thousands.

const EACH = 24;

const FIELD_NAMES = { AI: 'AI ML machine learning data science', CSE: 'CSE computer science IT', ECE: 'ECE electronics', EE: 'EE electrical', ROB: 'robotics', ME: 'mechanical', CE: 'civil', CHE: 'chemical', OTHER: '' };
const plain = (text) => String(text || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bbangalore\b/g, 'bengaluru').replace(/\bgurgaon\b/g, 'gurugram');
const words = (q) => plain(q).split(/\s+/).filter(Boolean);
// Every word typed has to be somewhere in the entry.
const matches = (typed, parts) => {
  if (!typed.length) return true;
  const text = plain(parts.flat().join(' '));
  return typed.every((word) => text.includes(word));
};
const named = (fields) => fields.map((field) => FIELD_NAMES[field]);

const time = (date) => (date ? new Date(date).getTime() : 0);
const newest = (a, b) => time(b.postedAt) - time(a.postedAt);
const byDeadline = (a, b) => (time(a.deadline) || Infinity) - (time(b.deadline) || Infinity) || newest(a, b);
const MODES = { remote: 0, onsite: 1, hybrid: 2 };
const SORTS = {
  remote: (a, b) => MODES[a.mode] - MODES[b.mode] || byDeadline(a, b),
  deadline: byDeadline,
  newest, // those without a posting date come last
};

function findInternships(items, { q = '', field = '', year = '', mode = '', sort = 'remote' }) {
  const typed = words(q);
  return items.filter((x) => (!field || x.fields.includes(field))
    && (!year || (year === 'none' ? !x.years.length : x.years.includes(Number(year))))
    && (!mode || x.mode === mode)
    && matches(typed, [x.title, x.organisation, x.location, named(x.fields), x.mode === 'onsite' ? 'on-site' : x.mode]))
    .sort(SORTS[sort] || SORTS.remote);
}

// The list already has the BTech labels in order.
function findProfessors(items, { q = '', field = '', institute = '', btech = '' }) {
  const typed = words(q);
  return items.filter((x) => (!field || x.fields.includes(field))
    && (!institute || x.institute === institute)
    && (!btech || x.btech.label === btech)
    && matches(typed, [x.name, x.title, x.institute, x.department, x.interests, named(x.fields)]));
}

const GROUPS = ['IIT', 'NIT', 'IISc', 'IIIT'];
function institutesOf(items) {
  const counts = new Map();
  for (const { institute, group } of items) counts.set(institute, { name: institute, group, count: (counts.get(institute)?.count || 0) + 1 });
  return [...counts.values()].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.name.localeCompare(b.name));
}

const FIND = { internships: findInternships, professors: findProfessors };

function search(part, items, query = {}) {
  const asked = Object.fromEntries(Object.entries(query).map(([key, value]) => [key, String(value).slice(0, 80)]));
  const found = FIND[part](items, asked);
  const page = Math.min(Math.max(Math.trunc(Number(asked.page)) || 1, 1), 1000);
  return {
    items: found.slice((page - 1) * EACH, page * EACH),
    found: found.length,
    all: items.length,
    more: found.length > page * EACH,
    ...(part === 'professors' && { institutes: institutesOf(items) }),
  };
}

module.exports = { EACH, findInternships, findProfessors, search };
