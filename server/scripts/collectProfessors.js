// Builds data/professors/<institute>.json from official faculty pages
// (data/facultyPages.js). Run it by hand, look at the changes, then commit them.
//
//   npm run collect:professors                 every institute not done in the last 25 days
//   npm run collect:professors -- iitk nitt    only these, even if done
//
// One institute at a time, saved as soon as it is done, so a run that stops
// carries on where it left off. Pages already read are kept in .cache/faculty
// for 25 days. An institute whose pages can't be read keeps its last good file.
// Needs no database and no keys.
//
// A BTech label is shown only after someone has read the quote behind it: add
// the key from .cache/to-review.json to data/btechReviewed.json with "open",
// "guided" or false, then run this again for that institute.
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const INSTITUTES = require('../data/facultyPages');
const { createReader } = require('../utils/politeFetch');
const faculty = require('../utils/facultyPages');
const groupBy = require('../utils/groupBy');
const { NO_TITLE, checkPerson, titlesComeFirst } = require('../utils/professors');

const OUT = path.join(__dirname, '../data/professors');
const CACHE = path.join(__dirname, '../.cache/faculty');
const FRESH_MS = 25 * 24 * 60 * 60 * 1000;
const AT_ONCE = 8; // people looked up together; each site still gets one request at a time
const today = new Date().toISOString().slice(0, 10);

// "iitk|Name|first words of the quote" -> "open", "guided" or false. For a list of
// students only its heading is there, with a code for the rest in place of names.
const REVIEWED = path.join(__dirname, '../data/btechReviewed.json');
const reviewed = JSON.parse(fs.readFileSync(REVIEWED, 'utf8'));
const code = (text) => createHash('sha1').update(text).digest('hex').slice(0, 8);
const reviewKey = (institute, person, full) => {
  const shown = faculty.withoutStudents(full);
  return `${institute.id}|${person.name}|${shown.slice(0, 80)}${shown === full ? '' : ` #${code(full)}`}`;
};
const TO_REVIEW = path.join(CACHE, '../to-review.json');
const toReview = []; // shown to whoever reviews them, never saved in the repo

const reader = createReader();
const failures = [];

// JSON lists can hold private details next to the public ones, so they are never
// saved, only kept in memory while their institute is read.
const inMemory = new Map();
const ERROR_PAGE = /<title>\s*(?:error(?: page)?|(?:error )?404[^<]{0,40}|(?:page )?not found|[^<]{0,40}page not found[^<]{0,40})\s*<\/title>/i;
async function page(url) {
  if (inMemory.has(url)) return inMemory.get(url);
  const file = path.join(CACHE, `${createHash('sha1').update(url).digest('hex')}.html`);
  if (fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < FRESH_MS) return fs.readFileSync(file, 'utf8');
  const text = await reader.getText(url);
  // Some sites send their error page as if all were well.
  if (ERROR_PAGE.test(text.slice(0, 5000))) throw new Error('HTTP 404 (an error page)');
  if (/^\s*[[{]/.test(text)) inMemory.set(url, text);
  else fs.writeFileSync(file, text);
  return text;
}

async function inBatches(items, work) {
  const queue = [...items.entries()];
  const results = [];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (queue.length) {
      const [i, item] = queue.shift();
      results[i] = await work(item);
    }
  }));
  return results;
}

const addressesOf = (address, { letters, pages }) => {
  if (letters) return [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter) => address.replace('{L}', letter));
  if (pages) return Array.from({ length: pages }, (_, i) => address.replace('{N}', i + 1));
  return [address];
};

// Pages of their own site that may say who they supervise.
const MORE = /^(?:(?:current |my |our |for |prospective |research )*(?:students?|group|team|people|members|lab members|openings?|opportunities|positions?|vacanc(?:y|ies)|join(?: us| me| the (?:group|lab))?|interns?(?:hips?)?|supervision|guidance|mentoring|student projects?|projects? guided|advisees)(?: (?:&|and) \w+)?|(?:list of |completed |ongoing |past |current |guided |supervised )*(?:b\.?\s?tech|btp|ug|under-?graduate)\.?\s*(?:projects?|students?|thes[ie]s|supervision|guidance|interns)?(?: \(?(?:guided|supervised|completed|supervision|guidance)\)?)?)$/i;
function ownPages(doc, url) {
  const { origin, pathname } = new URL(url);
  const base = pathname.replace(/(?:home|index)?[^/]*\.\w{3,5}$|home\/?$/i, '');
  if (base.length < 2 && !/^(?!www)[\w-]+\.(?:github\.io|profiles\.)/.test(new URL(url).hostname)) return [];
  return [...new Set(faculty.linksIn(doc, url).filter((link) => link.url.startsWith(origin + base) && MORE.test(link.text)).map((link) => link.url.replace(/#.*$/, '')))]
    .filter((link) => link !== url && !/\.(?:pdf|docx?|jpe?g|png)$/i.test(link)).slice(0, 2);
}

const OFFICE = /^(?:office|hod|head|info|admin\w*|webmaster|web|contact|dean\w*|director|registrar|dept\w*|cse|ece|eee?|me|it|cs|helpdesk|support|placement|tnp|library|pc|coordinator|dugc|dpgc|x{3,}|abc|test|name|username|email)(?:[._-]|@| \[)/i;

async function collect(institute) {
  inMemory.clear();
  const people = new Map();
  let read = 0;
  for (const [field, department, address, options = {}] of institute.pages) {
    for (const url of addressesOf(address, options)) {
      try {
        const html = await page(url);
        const found = faculty.readPage(html, { ...options, url, domain: institute.domain, mailDomain: institute.mailDomain });
        if (!found.length && !options.letters && !options.pages) throw new Error('Nobody was found on the page');
        read += 1;
        for (const person of found) {
          if (person.irregular || institute.moved?.[person.name]) continue;
          const own = field ? { field, department } : faculty.departmentFrom(person.lines);
          if (own && !own.field) continue; // mathematics, humanities and so on
          const key = person.name.toLowerCase().replace(/[^a-z]/g, '');
          const had = people.get(key);
          if (!had) people.set(key, { ...person, ...own, list: url });
          // Another list of the same people may have what the first one lacks.
          else if (!had.profile || !person.profile || had.profile.replace('://www.', '://') === person.profile.replace('://www.', '://')) for (const part of ['profile', 'email', 'phone', 'homepage', 'linkedin']) had[part] ||= person[part];
        }
      } catch (error) {
        failures.push(`${institute.id}: ${url} (${error.cause?.code || error.message})`);
      }
    }
  }
  if (!read) return null;

  // Everyone's own pages first: a line that several of them share is the site's, not theirs.
  const visited = await inBatches([...people.values()], async (person) => {
    // A list that came as data already has what their page shows.
    if (person.about) return { person, pages: person.about.length ? [{ url: person.profile, lines: person.about, doc: null, source: person.list }] : [] };
    const pages = [];
    const visit = async (url) => {
      try {
        const { lines, doc } = faculty.pageLines(await page(url));
        if (lines.length > 1) pages.push({ url, lines, doc });
        return doc;
      } catch (error) {
        // A link to a page that no longer exists helps no one. One that is only slow is kept.
        if (url === person.profile && /ENOTFOUND|HTTP 4(?:04|10)/.test(`${error.cause?.code} ${error.message}`)) person.gone = true;
        return null;
      }
    };
    for (const url of new Set([person.profile, person.homepage].filter(Boolean))) {
      const doc = await visit(url);
      if (doc) for (const more of ownPages(doc, url)) await visit(more);
    }
    return { person, pages };
  });
  const times = new Map();
  for (const { pages } of visited) {
    for (const line of new Set(pages.flatMap((p) => p.lines))) times.set(line, (times.get(line) || 0) + 1);
  }
  const common = new Set([...times].filter(([, n]) => n > 2).map(([line]) => line));
  // Menus are on most pages of a site, or of one department's folder on it.
  // "Machine learning" may be on a few, as a topic.
  const folders = new Map();
  const foldersOf = (url) => {
    const { host, pathname } = new URL(url);
    return [host, host + path.posix.dirname(pathname.replace(/\/$/, ''))];
  };
  for (const { url, lines } of visited.flatMap(({ pages }) => pages)) {
    for (const key of foldersOf(url)) {
      if (!folders.has(key)) folders.set(key, { pages: 0, lines: new Map() });
      const folder = folders.get(key);
      folder.pages += 1;
      for (const line of new Set(lines)) folder.lines.set(line, (folder.lines.get(line) || 0) + 1);
    }
  }
  const menuOf = (url) => new Set(foldersOf(url).flatMap((key) => {
    const folder = folders.get(key);
    folder.menu ??= [...folder.lines].filter(([, n]) => n > 2 && n >= folder.pages * 0.4).map(([line]) => line);
    return folder.menu;
  }));

  // What each of a person's pages gives as topics. The same list on three
  // people's pages is the department's, not theirs.
  const topics = new Map(visited.map(({ person, pages }) => [person, [person.interests, ...pages.map((p) => faculty.interestsFrom(p.lines, { site: menuOf(p.url), name: person.name })),
    ...pages.filter((p) => p.doc && p.lines.length < 15).map((p) => faculty.looseTopics(p.lines)), faculty.looseTopics(person.lines || [])].filter((list) => list.length)]));
  const sharedBy = new Map();
  for (const lists of topics.values()) for (const key of new Set(lists.map(String))) sharedBy.set(key, (sharedBy.get(key) || 0) + 1);

  const titleFirst = new Map(); // by list page
  const done = [];
  const dropped = { title: 0, department: 0, elsewhere: 0, left: 0, unconfirmed: 0 };
  for (const { person, pages } of visited) {
    if (faculty.postElsewhere(person.lines || [], institute.name)) { dropped.elsewhere += 1; continue; }
    if ([person.lines || [], ...pages.filter((p) => p.url === person.profile && p.lines.length < 15).map((p) => p.lines)].some((lines) => faculty.worksElsewhere(lines, institute.domain, institute.formerDomain))) { dropped.elsewhere += 1; continue; }
    if ([...(person.lines || []), ...pages.filter((p) => p.url === person.profile).flatMap((p) => faculty.linesByName(p.lines, person.name))].some((line) => line.length < 120 && (faculty.RETIRED.test(line) || faculty.AWAY.test(line)))) { dropped.left += 1; continue; }
    const theirs = pages.map((p) => ({ ...p, own: p.lines.filter((line) => !common.has(line)) }));
    const profile = theirs.find((p) => p.url === person.profile && p.doc);
    let { title } = person;
    let source = person.list;
    let proof = '';
    if (!title && profile) {
      source = profile.url;
      // "Professor, Ph.D (IIT Delhi)" may be on several people's pages, so look at all lines too.
      for (const lines of [profile.own, profile.lines]) {
        title = faculty.titleOnPage(lines, person.name);
        if (title && checkPerson({ name: person.name, title }, profile.lines.join('\n')) === 'ok') break;
        title = ''; // the page spells their name another way, or the title is someone else's
      }
      if (!title) ({ title, proof } = faculty.titleFromCareer(profile.own, institute.name) || { title: '', proof: '' });
    }
    const interests = topics.get(person).find((list) => list.length < 2 || sharedBy.get(String(list)) < 3) || [];
    if (!title) {
      // On the department's own faculty list, with topics and an official
      // address or their own page: faculty, though no title is given.
      const address = `${person.email} ${person.profile}`.toLowerCase();
      const theirsToo = person.name.toLowerCase().split(/[^a-z]+/).some((word) => word.length > 2 && address.includes(word.slice(0, 4)));
      const onProfile = theirsToo && profile && checkPerson({ name: person.name, title: NO_TITLE }, profile.lines.join('\n')) === 'ok';
      if (!(person.department || institute.noDepartments) || !interests.length || !((person.email && theirsToo) || onProfile)) { dropped.title += 1; continue; }
      title = NO_TITLE;
      source = person.list;
    }
    const own = person.department ? person : profile && !institute.noDepartments && (institute.departmentSites ? faculty.departmentOfSite(profile.lines) : faculty.departmentFrom(faculty.linesByName(profile.lines, person.name)));
    // An institute without departments: their own topics say what they work on,
    // unless their doctorate is in mathematics, physics and so on.
    const noDepartment = !own && institute.noDepartments && !faculty.notEngineer([...(person.lines || []), ...(profile?.lines || [])]);
    const fields = own?.field || (noDepartment && faculty.mostlyEngineering(interests)) ? faculty.fieldsFor(own?.field, interests) : [];
    // Not engineering, or not stated anywhere.
    if (!fields.length) { dropped.department += 1; continue; }

    // Their list page and their profile both have to be the institute's own.
    const onList = source === person.list;
    const text = onList ? faculty.sourceText(await page(source), institute.pages.find(([, , address]) => address === source)?.[3]?.until) : profile.lines.join('\n');
    if (onList && !titleFirst.has(source)) titleFirst.set(source, titlesComeFirst(visited.map((v) => v.person).filter((p) => p.list === source), text));
    if (checkPerson({ name: person.name, title, proof }, text, onList && titleFirst.get(source)) !== 'ok') { dropped.unconfirmed += 1; continue; }

    const emails = [person.email, ...(profile ? faculty.emailsFrom('', profile.own.join('\n'), [institute.domain, institute.mailDomain].filter(Boolean).join('|')) : [])].filter((email) => email && !OFFICE.test(email));
    const surname = person.name.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 2);
    const email = person.email && !OFFICE.test(person.email) ? person.email : emails.find((one) => surname.some((word) => one.includes(word.slice(0, 4)))) || '';
    const linkedin = person.linkedin || (profile ? faculty.linkedinIn(faculty.linksIn(profile.doc, profile.url), person.name) : '');
    const evidence = theirs.map((p) => ({ ...faculty.btechEvidence(p.lines, { common, rejected: (full) => reviewed[reviewKey(institute, person, full)] === false }), url: p.url, source: p.source })).filter((e) => e.label);
    // Only what someone has read and agreed with. The rest is listed for review.
    const agreed = evidence.map((e) => {
      const key = reviewKey(institute, person, e.full);
      const decision = reviewed[key];
      if (decision === undefined) toReview.push({ key, label: e.label, quote: e.full, url: e.url });
      return decision && { ...e, label: decision };
    }).filter(Boolean);
    const btech = agreed.find((e) => e.label === 'open') || agreed[0];
    done.push({
      name: person.name,
      title,
      ...(proof && { proof }),
      department: `${own?.department || ''}${person.lines.some((line) => /\bjoint (?:faculty|appointment|professor)\b/i.test(line)) ? ' (joint faculty)' : ''}`,
      fields,
      interests,
      url: (!person.gone && person.profile) || person.list,
      source,
      ...(email && { email }),
      ...((person.phone || (profile && faculty.officePhone(profile.own))) && { phone: person.phone || faculty.officePhone(profile.own) }),
      ...(linkedin && { linkedin }),
      ...(btech && { btech: { label: btech.label, quote: btech.quote, url: btech.url, ...(btech.source && { source: btech.source }) } }),
      checked: today,
    });
  }
  // The same person on two lists, such as "P. Rao" and "Rao P", or "Mitesh M. Khapra" and "Mitesh Khapra".
  const wordsOf = (name) => name.replace(/\(.*?\)/g, ' ').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const fits = (short, long) => short.every((word) => long.some((other) => other === word || (word.length === 1 && other[0] === word)))
    && short.filter((word) => word.length > 2 && long.includes(word)).length > 1
    && long.filter((word) => !short.some((other) => other[0] === word[0])).every((word) => word.length === 1);
  const same = (a, b) => {
    const [one, two] = [wordsOf(a.name), wordsOf(b.name)];
    if ([...one].sort().join() === [...two].sort().join()) return a.email === b.email || a.url === b.url;
    // Two lists of one institute can show two addresses, but the topics are the same.
    if (a.department !== b.department && (fits(one, two) || fits(two, one)) && a.interests.some((topic) => b.interests.some((other) => other.toLowerCase() === topic.toLowerCase()))) return true;
    return a.email && a.email === b.email && one.at(-1) === two.at(-1) && one[0][0] === two[0][0];
  };
  for (let i = done.length - 1; i > 0; i -= 1) if (done.slice(0, i).some((other) => same(other, done[i]))) done.splice(i, 1);
  // One address on two people's entries belongs to the one it names.
  for (const group of groupBy(done.filter((p) => p.email), (p) => p.email.toLowerCase()).values()) {
    const named = group.filter((p) => wordsOf(p.name).some((word) => word.length > 2 && p.email.toLowerCase().split(/@| \[/)[0].includes(word.slice(0, 5))));
    if (group.length > 1) for (const p of group) if (named.length !== 1 || p !== named[0]) delete p.email;
  }
  // A number or address that several people share is their department's.
  for (const part of ['phone', 'email']) {
    const uses = groupBy(done.filter((p) => p[part]), (p) => p[part]);
    for (const group of uses.values()) if (group.length > 2) for (const p of group) delete p[part];
  }
  done.sort((a, b) => a.name.localeCompare(b.name));
  return { people: done, dropped };
}

const save = (institute, people) => fs.writeFileSync(path.join(OUT, `${institute.id}.json`),
  `{"institute":${JSON.stringify(institute.name)},"group":"${institute.group}","collected":"${today}","people":[\n${people.map((p) => `  ${JSON.stringify(p)}`).join(',\n')}\n]}\n`);

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(CACHE, { recursive: true });
  const asked = process.argv.slice(2);
  const unknown = asked.find((id) => !INSTITUTES.some((one) => one.id === id));
  if (unknown) throw new Error(`"${unknown}" isn't in data/facultyPages.js`);
  for (const institute of INSTITUTES) {
    const file = path.join(OUT, `${institute.id}.json`);
    const before = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
    if (asked.length ? !asked.includes(institute.id) : before && Date.now() - Date.parse(before.collected) < FRESH_MS) continue;
    const startedAt = Date.now();
    const result = await collect(institute);
    const count = result?.people.length || 0;
    // Far fewer people than last time means a page changed, not that they left.
    if (!count || (before && count < before.people.length * 0.6)) {
      failures.push(`${institute.id}: found ${count}, kept the last ${before?.people.length || 0}`);
      console.log(`${institute.name}: kept as it was`);
      continue;
    }
    save(institute, result.people);
    // This institute's quotes replace its earlier ones; the others' stay.
    const waiting = fs.existsSync(TO_REVIEW) ? JSON.parse(fs.readFileSync(TO_REVIEW, 'utf8')) : [];
    const starts = `${institute.id}|`;
    fs.writeFileSync(TO_REVIEW, JSON.stringify([...waiting, ...toReview].filter((q, i, all) => !q.key.startsWith(starts) || (i >= waiting.length && all.findIndex((other, j) => j >= waiting.length && other.key === q.key) === i)).filter((q, i, all) => all.findIndex((other) => other.key === q.key) === i), null, 1));
    const label = (name) => result.people.filter((p) => p.btech?.label === name).length;
    console.log(`${institute.name}: ${count} professors, ${result.people.filter((p) => p.interests.length).length} with interests, ${result.people.filter((p) => p.email).length} with email, ${label('open')} open to BTech, ${label('guided')} guided BTech; left out ${JSON.stringify(result.dropped)}; ${Math.round((Date.now() - startedAt) / 1000)}s`);
  }
  if (toReview.length) console.log(`\n${toReview.length} quotes about BTech students to read: see .cache/to-review.json, and put the answers in data/btechReviewed.json`);
  if (failures.length) console.log(`\nCouldn't be read:\n${failures.map((line) => `  ${line}`).join('\n')}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => process.exit());
