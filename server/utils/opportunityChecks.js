// What has to be true of the lists on /internships-professors. Run after every
// refresh, by npm run check:opportunities, and in the tests.

const INSTITUTES = require('../data/facultyPages');
const { PERSONAL } = require('./facultyPages');
const groupBy = require('./groupBy');
const { isOtherWork, notForUndergraduates } = require('./internshipRules');

const MIN_INDIA = 0.9;
const MIN_PROFESSORS = 200;
const plain = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function repeated(items, keyOf) {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });
}

// Each check: what should hold, and the entries that break it.
function checkInternships(items) {
  const india = items.filter((x) => x.india).length;
  const names = (list) => list.map((x) => `${x.title} (${x.organisation})`);
  return [
    { name: `at least 90% for India (${items.length ? ((india / items.length) * 100).toFixed(1) : 0}%)`, bad: items.length && india / items.length >= MIN_INDIA ? [] : [`${india} of ${items.length}`] },
    { name: 'no on-site or hybrid work outside India', bad: names(items.filter((x) => !x.india && x.mode !== 'remote')) },
    { name: 'a work mode, company and place on each', bad: names(items.filter((x) => !['remote', 'hybrid', 'onsite'].includes(x.mode) || !x.organisation || !x.location)) },
    { name: 'undergraduate engineering only', bad: names(items.filter((x) => !x.fields?.length || isOtherWork(x.title) || notForUndergraduates(x.title, x.eligibility || ''))) },
    { name: 'no duplicates', bad: names([...repeated(items, (x) => x.url), ...repeated(items, (x) => [x.organisation, x.title, x.location].map(plain).join('|'))]) },
  ];
}

const SOCIAL = /linkedin\.com|facebook\.com|twitter\.com|x\.com/i;
// An email has to be on the institute's own domain, as listed in data/facultyPages.js.
const DOMAINS = new Map(INSTITUTES.map((one) => [one.name, [one.domain, one.mailDomain].filter(Boolean)]));
const isOfficial = ({ email, institute }) => {
  const host = email.split(/@|\[at\]\s*/).at(-1).trim().toLowerCase();
  return (DOMAINS.get(institute) || []).some((domain) => host === domain || host.endsWith(`.${domain}`));
};

// Someone who has moved can still be on their old institute's page: the same name
// with mostly the same topics. Put the old one under "moved" in data/facultyPages.js.
function atTwoInstitutes(items) {
  return [...groupBy(items, (x) => plain(x.name)).values()].flatMap((group) => group.filter((x, i) => group.slice(0, i).some((other) => {
    const [mine, theirs] = [x, other].map((one) => one.interests.map(plain));
    const shared = mine.filter((topic) => theirs.includes(topic)).length;
    return other.institute !== x.institute && shared > 1 && shared * 2 >= Math.max(mine.length, theirs.length);
  })));
}

function checkProfessorList(items, { least = MIN_PROFESSORS } = {}) {
  const names = (list) => list.map((x) => `${x.name} (${x.institute})`);
  return [
    { name: `at least ${least} professors (${items.length})`, bad: items.length >= least ? [] : [`${items.length}`] },
    { name: 'no duplicates', bad: names([
      // "P. Rao" and "Rao P" are one person, and so are two entries with one address.
      ...repeated(items, (x) => [x.institute, ...plain(x.name).split(' ').sort()].join(' ')),
      ...repeated(items.filter((x) => x.email), (x) => `${x.institute} ${x.email}`.toLowerCase()),
    ]) },
    { name: 'nobody at two institutes', bad: names(atTwoInstitutes(items)) },
    { name: 'a name, title, institute, field and official link on each', bad: names(items.filter((x) => !x.name || !x.title || !x.institute || !x.fields?.length || !/^https?:\/\//.test(x.url) || SOCIAL.test(x.url))) },
    { name: 'a quote and a link behind every BTech label', bad: names(items.filter((x) => x.btech && x.btech.label !== 'none' && !(x.btech.quote && /^https?:\/\//.test(x.btech.url) && !SOCIAL.test(x.btech.url)))) },
    { name: 'no home addresses or personal numbers in any text', bad: names(items.filter((x) => PERSONAL.test([x.title, x.department, ...x.interests, x.btech?.quote].join(' ; ')))) },
    { name: 'no private email addresses or mobile numbers', bad: names(items.filter((x) => (x.email && !isOfficial(x)) || /^\+?(?:91)?[\s-]*[6-9]\d{9}$/.test(x.phone || ''))) },
    { name: 'the source and the day it was checked', bad: names(items.filter((x) => !/^https?:\/\//.test(x.source) || Number.isNaN(Date.parse(x.checkedAt || x.checked)))) },
  ];
}

const describe = (checks) => checks.map(({ name, bad }) => `  ${bad.length ? 'PROBLEM' : 'ok'}: ${name}${bad.length ? `: ${bad.slice(0, 5).join('; ')}${bad.length > 5 ? ` and ${bad.length - 5} more` : ''}` : ''}`).join('\n');

module.exports = { checkInternships, checkProfessorList, describe };
