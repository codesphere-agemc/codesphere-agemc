// Professors shown on /internships-professors. scripts/collectProfessors.js
// builds the list, one file per institute in data/professors; this checks each
// person against their institute's own page once a month.
//
// - Name and title found: confirmed today.
// - Name found with another title: the page's title is shown from now on.
// - Name gone from a page that still lists others: left out.
// - Page can't be read, or nobody on it is found (redesigned): the last good
//   check stays, and the person is left out after UNCONFIRMED_DAYS without one.
// - The sentence behind a BTech label gone from its page: back to "Not confirmed".

const fs = require('fs');
const path = require('path');
const { ProfessorCheck } = require('../models/Opportunity');
const { htmlToText } = require('./politeFetch');
const groupBy = require('./groupBy');
const { fixTitles, pageLines, sourceText } = require('./facultyPages');
const institutes = require('../data/facultyPages');

const DAY = 86400000;
const UNCONFIRMED_DAYS = 100;
const NEAR = 260; // the title has to follow the name this closely

const FOLDER = path.join(__dirname, '../data/professors');
let loaded = null;
function allProfessors() {
  loaded ??= fs.readdirSync(FOLDER).filter((file) => file.endsWith('.json')).sort().flatMap((file) => {
    const { institute, group, people } = JSON.parse(fs.readFileSync(path.join(FOLDER, file), 'utf8'));
    return people.map((person) => ({ ...person, institute, group }));
  });
  return loaded;
}

// Lists that go on with past or visiting faculty after a heading.
const UNTIL = new Map(institutes.flatMap(({ pages }) => pages.map(([, , url, options]) => [url, options?.until])));

const keyOf = (p) => `${p.institute}: ${p.name}`;
const plain = (text) => fixTitles(String(text)).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const TITLE = /\b(?:(assistant|associate|distinguished|emeritus|honorary|hon|visiting|adjunct) )?professor\b(?: (hag|emeritus|of practice)\b)?/;
const rank = (title) => {
  const match = plain(title).match(TITLE);
  return match ? `${match[1] || ''} professor`.trim() : '';
};
// For someone whose department lists them without saying which professor they are.
const NO_TITLE = 'Faculty member';
const LABEL = { professor: 'Professor', 'assistant professor': 'Assistant Professor', 'associate professor': 'Associate Professor' };

// Most pages put the title after the name, a few before it. Without knowing which,
// the next person's title would be taken for this one's.
const BEFORE = new RegExp(`${TITLE.source} (?:(?:dr|prof|mr|ms|mrs|shri|smt) )*$`);
function titlesComeFirst(people, text) {
  const page = ` ${plain(text)} `;
  let before = 0;
  let after = 0;
  for (const person of people) {
    const name = ` ${plain(person.name)} `;
    const at = page.indexOf(name);
    if (at < 0 || !rank(person.title)) continue;
    if (rank(page.slice(Math.max(0, at - 60), at + 1).match(BEFORE)?.[0] || '') === rank(person.title)) before += 1;
    if (rank(page.slice(at + name.length, at + name.length + NEAR)) === rank(person.title)) after += 1;
  }
  return before > after;
}

// 'ok', 'missing', or the new title.
function checkPerson(person, text, titleFirst = false) {
  const page = ` ${plain(text)} `;
  const name = ` ${plain(person.name)} `;
  // The title isn't next to the name: look for the line that gave it.
  if (person.proof || person.title === NO_TITLE) return page.includes(name) && page.includes(` ${plain(person.proof || '')} `.replace(/^ +$/, '')) ? 'ok' : 'missing';
  let other = '';
  for (let at = page.indexOf(name); at >= 0; at = page.indexOf(name, at + 1)) {
    const found = titleFirst ? rank(page.slice(Math.max(0, at - 60), at + 1).match(BEFORE)?.[0] || '') : rank(page.slice(at + name.length, at + name.length + NEAR));
    if (found === rank(person.title)) return 'ok';
    other ||= found;
  }
  return LABEL[other] || 'missing';
}

// The first words of the quote are enough: a page may add to its list.
const stillSays = (quote, text) => ` ${plain(text)} `.includes(` ${plain(quote).split(' ').slice(0, 8).join(' ')}`);

async function checkProfessors(reader, { people = allProfessors(), now = new Date() } = {}) {
  const sources = [];
  const visit = async (groups, work) => Promise.all([...groups].map(async ([page, group]) => {
    const source = { name: new URL(page).hostname, url: page, count: 0, ok: true };
    sources.push(source);
    try {
      await work(source, group, await reader.getText(page));
    } catch (error) {
      Object.assign(source, { ok: false, error: String(error.cause?.code || error.message).slice(0, 200) });
    }
  }));
  const save = (person, change) => ProfessorCheck.updateOne({ _id: keyOf(person) }, { $set: change }, { upsert: true });
  const note = (source, text) => { source.notes = [...(source.notes || []), text]; };

  await visit(groupBy(people, (person) => person.source), async (source, group, body) => {
    const text = sourceText(body, UNTIL.get(source.url));
    const titleFirst = titlesComeFirst(group, text);
    const results = group.map((person) => [person, checkPerson(person, text, titleFirst)]);
    if (results.every(([, result]) => result === 'missing')) throw new Error('Nobody listed was found on the page');
    for (const [person, result] of results) {
      const missing = result === 'missing';
      if (!missing) source.count += 1;
      if (result !== 'ok') note(source, missing ? `${person.name} is no longer listed` : `${person.name} is now ${result}`);
      await save(person, { missing, ...(missing ? { missingAt: now } : { checkedAt: now, title: result === 'ok' ? person.title : result }) });
    }
  });

  // These add no one to the count: they are the same people.
  await visit(groupBy(people.filter((person) => person.btech), (person) => person.btech.source || person.btech.url), async (source, group, body) => {
    // Data holds pieces of HTML inside text.
    const text = /^\s*[[{]/.test(body) ? htmlToText(body.replace(/\\[ntr"]/g, ' ')) : pageLines(body).lines.join('\n');
    if (text.length < 200) throw new Error('The page has no text');
    for (const person of group) {
      const btechGone = !stillSays(person.btech.quote, text);
      if (btechGone) note(source, `${person.name}: the page no longer says "${person.btech.quote.slice(0, 80)}"`);
      await save(person, { btechGone, btechCheckedAt: now });
    }
  });
  return sources.sort((a, b) => a.url.localeCompare(b.url));
}

const ORDER = { open: 0, guided: 1, none: 2 };

async function listProfessors({ people = allProfessors(), now = new Date(Date.now()) } = {}) {
  const checks = new Map((await ProfessorCheck.find().lean()).map((check) => [check._id, check]));
  return people.flatMap((person) => {
    const check = checks.get(keyOf(person));
    const inFile = new Date(`${person.checked}T00:00:00Z`);
    // A file collected after a check is the newer of the two.
    const newer = check?.checkedAt > inFile ? check : null;
    const checkedAt = newer?.checkedAt || inFile;
    if ((check?.missing && check.missingAt > inFile) || now - checkedAt > UNCONFIRMED_DAYS * DAY) return [];
    const { name, institute, group, department, fields, interests, url, source, email, phone, linkedin } = person;
    const btech = person.btech && !(check?.btechGone && check.btechCheckedAt > inFile) ? person.btech : { label: 'none' };
    return [{ id: keyOf(person), name, title: newer?.title || person.title, institute, group, department, fields, interests, url, source, email, phone, linkedin, btech, checkedAt }];
  }).sort((a, b) => ORDER[a.btech.label] - ORDER[b.btech.label] || a.name.localeCompare(b.name));
}

module.exports = { NO_TITLE, allProfessors, checkPerson, titlesComeFirst, checkProfessors, listProfessors };
