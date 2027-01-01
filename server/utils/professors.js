// Professors shown on /internships-professors. The list is data/professors.json;
// this checks each person against their university's own page once a month.
//
// - Name and title found: confirmed today.
// - Name found with another title: the page's title is shown from now on.
// - Name gone from a page that still lists others: left out.
// - Page can't be read, or nobody on it is found (redesigned): the last good
//   check stays, and the person is left out after UNCONFIRMED_DAYS without one.

const PROFESSORS = require('../data/professors.json');
const { ProfessorCheck } = require('../models/Opportunity');
const { htmlToText } = require('./politeFetch');

const DAY = 86400000;
const UNCONFIRMED_DAYS = 100;
const NEAR = 260; // the title has to follow the name this closely

const keyOf = (p) => `${p.university}: ${p.name}`;
const pageOf = (p) => p.source || p.url;
const plain = (text) => String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const TITLE = /\b(?:(assistant|associate|distinguished|emeritus|honorary|hon|visiting|adjunct) )?professor\b(?: (hag|emeritus|of practice)\b)?/;
const rank = (title) => {
  const match = plain(title).match(TITLE);
  return match ? `${match[1] || ''} professor`.trim() : '';
};
const LABEL = { professor: 'Professor', 'assistant professor': 'Assistant Professor', 'associate professor': 'Associate Professor' };

// 'ok', 'missing', or the new title.
function checkPerson(person, text) {
  const page = ` ${plain(text)} `;
  if (person.confirm) return person.confirm.every((phrase) => page.includes(` ${plain(phrase)} `)) ? 'ok' : 'missing';
  const name = ` ${plain(person.nameOnPage || person.name)} `;
  let other = '';
  for (let at = page.indexOf(name); at >= 0; at = page.indexOf(name, at + 1)) {
    const found = rank(page.slice(at + name.length, at + name.length + NEAR));
    if (found === rank(person.title)) return 'ok';
    other ||= found;
  }
  return LABEL[other] || 'missing';
}

async function checkProfessors(reader, { people = PROFESSORS, now = new Date() } = {}) {
  const byPage = Map.groupBy(people, pageOf);
  const sources = [];
  await Promise.all([...byPage].map(async ([page, group]) => {
    const source = { name: new URL(page).hostname, url: page, count: 0, ok: true };
    sources.push(source);
    try {
      const text = htmlToText(await reader.getText(page));
      const results = group.map((person) => [person, checkPerson(person, text)]);
      if (results.every(([, result]) => result === 'missing')) throw new Error('Nobody listed was found on the page');
      for (const [person, result] of results) {
        const missing = result === 'missing';
        if (!missing) source.count += 1;
        if (result !== 'ok') source.notes = [...(source.notes || []), missing ? `${person.name} is no longer listed` : `${person.name} is now ${result}`];
        await ProfessorCheck.updateOne({ _id: keyOf(person) }, {
          $set: { missing, ...(missing ? {} : { checkedAt: now, title: result === 'ok' ? person.title : result }) },
        }, { upsert: true });
      }
    } catch (error) {
      Object.assign(source, { ok: false, error: String(error.cause?.code || error.message).slice(0, 200) });
    }
  }));
  return sources.sort((a, b) => a.url.localeCompare(b.url));
}

async function listProfessors({ people = PROFESSORS, now = new Date() } = {}) {
  const checks = new Map((await ProfessorCheck.find().lean()).map((check) => [check._id, check]));
  return people.flatMap((person) => {
    const check = checks.get(keyOf(person));
    const inFile = new Date(`${person.checked}T00:00:00Z`);
    // Someone who edits the file after a check has looked at the page themselves.
    const newer = check?.checkedAt > inFile ? check : null;
    const checkedAt = newer?.checkedAt || inFile;
    if (check?.missing || now - checkedAt > UNCONFIRMED_DAYS * DAY) return [];
    const { name, field, university, department, interests, url } = person;
    return [{ id: keyOf(person), name, title: newer?.title || person.title, field, university, department, interests, url, checkedAt }];
  });
}

module.exports = { checkPerson, checkProfessors, listProfessors };
