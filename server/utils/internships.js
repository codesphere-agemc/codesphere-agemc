// Collects open undergraduate engineering internships in India from AICTE's
// National Internship Portal, company job boards (data/internshipCompanies.js)
// and official programme pages (data/internshipProgrammes.js). What counts is
// decided in internshipRules.js. Only what a source states is stored.

const COMPANIES = require('../data/internshipCompanies');
const PROGRAMMES = require('../data/internshipProgrammes');
const { Internship } = require('../models/Opportunity');
const groupBy = require('./groupBy');
const { htmlToText } = require('./politeFetch');
const rules = require('./internshipRules');

const { clean } = rules;
const DAY = 86400000;
const KEEP_DAYS = 30; // how long listings of a failing source stay
// Raise this after changing how listings are read, so unchanged ones are read again.
const RULES = 2;

const date = (value) => {
  const parsed = value ? new Date(value) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined;
};
const webUrl = (value) => (/^https:\/\//i.test(value || '') ? String(value) : '');

// Some boards give an office code: "US-CA-Campbell-254" is Campbell, US.
// Old city names are written the official way, so one search finds both.
const placeOf = (location) => clean(location, 400)
  .replace(/(^|; )([A-Z]{2})-(?:[A-Z]{2}-)?([A-Z][a-z][A-Za-z ]*)-[^;]*/g, '$1$3, $2')
  .replace(/\bBangalore\b/gi, 'Bengaluru').replace(/\bGurgaon\b/gi, 'Gurugram').replace(/\bIND\b/g, 'India').slice(0, 160);

// The first line or sentence that fits, or nothing. "e.g." and "Ph.D." don't end one.
function quote(text, patterns, max = 220) {
  const parts = text.split(/\n|(?<=[.!?;])(?<!\b\w{1,2}\.\w\.)\s+(?=[A-Z•])/).map((part) => part.replace(/^[\s•*·–-]+/, '').trim());
  for (const pattern of patterns) {
    const found = parts.find((part) => part.length >= 12 && part.length <= max && pattern.test(part) && !/\b(?:in|of|or|and|the|a|to|for)$/i.test(part));
    if (found) return clean(found, max);
  }
  return '';
}

const PHD = /\bph\.?d\b/i;
function eligibilityOf(title, text) {
  // "Co-ops are only for…" is about another kind of placement.
  const found = quote(text.replace(/^.*\bco-?ops? are\b.*$/gim, ''), ELIGIBILITY);
  // "inElectronics": the space was lost where the bold text ended.
  return PHD.test(title) && !PHD.test(found) ? 'PhD students' : found.replace(/\b(in|of)(?=[A-Z][a-z]{3})/g, '$1 ');
}
const ELIGIBILITY = [
  /\b(?:currently|must be|you are|you're)\b.{0,40}\b(?:pursuing|enrolled|working towards?|studying)\b/i,
  /\b(?:pursuing|enrolled in|working towards?)\b.{0,80}\b(?:degree|bachelor|master|ph\.?d|undergrad\w*|b\.?tech|program)/i,
  /\b(?:20\d\d graduates?|graduat(?:ing|ion)\b.{0,40}\b20\d\d|cgpa|final.year|penultimate)\b/i,
  /\b(?:bachelor|master|ph\.?d|b\.?tech)\b.{0,80}\b(?:student|candidate|degree in)/i,
];

const MONEY = /(?:[$₹€£]|\b(?:USD|INR|EUR|GBP|CAD|SGD|CHF|PLN)\b)\s?\d/;
const PAY_WORD = /\b(?:stipend|hourly|per hour|per month|monthly|weekly|salary|pay|compensation|wage)\b/i;
const payOf = (text) => quote(text.split('\n').filter((line) => MONEY.test(line) && PAY_WORD.test(line)).join('\n'), [MONEY], 180);

const money = (cents, currency) => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2, trailingZeroDisplay: 'stripIfInteger' }).format(cents / 100);

function payRange({ min_cents: min, max_cents: max, currency_type: currency, title }) {
  const label = clean(title, 80).replace(/\s*:\s*$/, '');
  return `${money(min, currency)}${max > min ? ` to ${money(max, currency)}` : ''}${label ? ` (${label})` : ''}`;
}

// ---------- Job boards ----------

const BOARDS = {
  greenhouse: {
    url: (board) => `https://boards-api.greenhouse.io/v1/boards/${board}/jobs`,
    jobs: (data) => data.jobs.map((job) => ({
      id: String(job.id),
      title: job.title,
      location: job.location?.name,
      mode: rules.modeOf(job.location?.name),
      postedAt: job.first_published,
      deadline: job.application_deadline,
      url: job.absolute_url,
      version: `${RULES}:${job.updated_at}`,
      // The list leaves out the description and pay, so each match is opened.
      details: async (reader, board) => {
        const full = await reader.getJson(`${BOARDS.greenhouse.url(board)}/${job.id}?pay_transparency=true`);
        const range = full.pay_input_ranges?.[0];
        return {
          team: (full.departments || []).map((d) => d.name).join(' '),
          text: htmlToText(htmlToText(full.content)), // it is HTML, escaped once more
          pay: range ? payRange(range) : '',
        };
      },
    })),
  },
  lever: {
    url: (board) => `https://api.lever.co/v0/postings/${board}?mode=json`,
    jobs: (data) => data.map((job) => ({
      id: job.id,
      title: job.text,
      intern: /^intern/i.test(job.categories?.commitment || ''),
      team: [job.categories?.department, job.categories?.team].filter(Boolean).join(' '),
      location: (job.categories?.allLocations?.length ? job.categories.allLocations : [job.categories?.location]).filter(Boolean).join('; '),
      mode: rules.modeOf(job.workplaceType, job.categories?.location),
      postedAt: job.createdAt,
      url: job.hostedUrl,
      text: [job.descriptionPlain, ...(job.lists || []).map((list) => htmlToText(list.content)), job.additionalPlain].filter(Boolean).join('\n'),
      pay: job.salaryRange ? `${job.salaryRange.currency} ${job.salaryRange.min.toLocaleString('en-US')} to ${job.salaryRange.max.toLocaleString('en-US')}${job.salaryRange.interval ? `, ${job.salaryRange.interval.replace(/-/g, ' ')}` : ''}` : '',
    })),
  },
  ashby: {
    url: (board) => `https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=true`,
    jobs: (data) => data.jobs.filter((job) => job.isListed !== false).map((job) => ({
      id: job.id,
      title: job.title,
      intern: job.employmentType === 'Intern',
      team: [job.department, job.team].filter(Boolean).join(' '),
      location: [job.location, ...(job.secondaryLocations || []).map((place) => place.location)].filter(Boolean).join('; '),
      // Ashby also sets isRemote on office jobs with some days at home.
      mode: rules.modeOf(job.workplaceType || (job.isRemote ? 'remote' : ''), job.location),
      postedAt: job.publishedAt,
      url: job.jobUrl,
      text: job.descriptionPlain || '',
      pay: job.shouldDisplayCompensationOnJobPostings === false ? '' : job.compensation?.compensationTierSummary,
    })),
  },
  amazon: {
    url: () => 'https://www.amazon.jobs/en/search.json?normalized_country_code%5B%5D=IND&base_query=intern&result_limit=100',
    mayBeEmpty: true, // the search itself is for internships in India
    jobs: (data) => data.jobs.map((job) => ({
      id: String(job.id_icims),
      title: job.title,
      team: job.job_category,
      location: job.normalized_location,
      mode: rules.modeOf(job.normalized_location),
      postedAt: job.posted_date && `${job.posted_date} UTC`,
      url: `https://www.amazon.jobs${job.job_path}`,
      text: [job.basic_qualifications, job.preferred_qualifications, job.description].map(htmlToText).join('\n'),
    })),
  },
  // Career sites on Workday: <host>.myworkdayjobs.com/<site>.
  workday: {
    url: (board) => `https://${board.split('/')[0]}.myworkdayjobs.com/wday/cxs/${board.split('.')[0]}/${board.split('/')[1]}/jobs`,
    mayBeEmpty: true,
    // Its filter for India has another name on each site, so look it up first.
    load: async (reader, url, board) => {
      await reader.checkAllowed(`https://${board.split('/')[0]}.myworkdayjobs.com/${board.split('/')[1]}/`);
      const ask = (appliedFacets, offset = 0) => reader.getJson(url, { appliedFacets, limit: 20, offset, searchText: 'intern' });
      const india = (facets) => {
        for (const facet of facets || []) {
          for (const value of facet.values || []) {
            if (value.id && /^india$/i.test(value.descriptor)) return { [value.facetParameter || facet.facetParameter]: [value.id] };
            const inside = value.values && india([value]);
            if (inside) return inside;
          }
        }
        return null;
      };
      const all = await ask({});
      if (!Array.isArray(all.jobPostings)) throw new Error('The site answered in another form');
      const filter = india(all.facets);
      if (!filter) return [];
      const jobs = [];
      for (let total = 1; jobs.length < Math.min(total, 100);) {
        const page = await ask(filter, jobs.length);
        total = page.total || total;
        if (!page.jobPostings?.length) break;
        jobs.push(...page.jobPostings);
      }
      return jobs;
    },
    jobs: (list, board) => list.filter((job) => job.externalPath).map((job) => ({
      id: job.externalPath.split('_').at(-1),
      title: job.title,
      location: 'India',
      mode: 'onsite',
      url: `https://${board.split('/')[0]}.myworkdayjobs.com/${board.split('/')[1]}${job.externalPath}`,
      details: async (reader) => {
        const full = (await reader.getJson(`${BOARDS.workday.url(board).replace(/\/jobs$/, '')}${job.externalPath}`)).jobPostingInfo;
        return {
          location: [full.location, ...(full.additionalLocations || [])].map((place) => (rules.isIndia(place) ? place : `${place}, ${full.country?.descriptor || ''}`)).join('; '),
          mode: rules.modeOf(full.remoteType, full.location),
          text: htmlToText(full.jobDescription),
          postedAt: full.startDate,
        };
      },
    })),
  },
};

// A listing that passes the rules, or the reason it doesn't.
function judge({ title, team, text, location, mode, degrees = [], skills = [], known }, now) {
  if (rules.isOtherWork(title)) return { out: 'not engineering work' };
  if (rules.isPastRound(title, now)) return { out: 'a past round' };
  const india = rules.isIndia(location);
  if (!india && (mode !== 'remote' || !rules.acceptsIndia(location, text))) return { out: 'outside India' };
  const fields = rules.fieldsOf(title, team, known, skills);
  if (!fields.length) return { out: 'not engineering work' };
  const barred = rules.notForUndergraduates(title, text, degrees);
  if (barred) return { out: barred };
  if (rules.chargesFee(text)) return { out: 'from an employer that charges students a fee' };
  return { india, fields, ...rules.yearsIn(`${title}\n${text}`) };
}

// "732 read, 250 kept. Left out: 210 not engineering work, 12 …"
const tally = (read, kept, reasons) => {
  const counts = [...groupBy(reasons, (reason) => reason)].map(([reason, list]) => `${list.length} ${reason}`);
  return `${read} read, ${kept} kept${counts.length ? `. Left out: ${counts.join(', ')}` : ''}`;
};

async function readBoard({ type, board, organisation, known, name }, reader, { now }) {
  const from = BOARDS[type];
  const jobs = from.jobs(await (from.load ? from.load(reader, from.url(board), board) : reader.getJson(from.url(board))), board);
  if (!jobs.length && !from.mayBeEmpty) throw new Error('The board lists no jobs at all');
  const stored = new Map((await Internship.find({ source: name }).lean()).map((row) => [row._id, row]));
  const near = jobs.filter((job) => (rules.INTERNSHIP.test(job.title) || job.intern) && webUrl(job.url)
    && !rules.isOtherWork(job.title) && !rules.isPastRound(job.title, now) && (rules.isIndia(job.location || '') || job.mode === 'remote'));

  const rows = [];
  for (const job of near) {
    const _id = `${name}:${job.id}`;
    const before = stored.get(_id);
    if (job.version && before?.version === job.version) {
      const { firstSeenAt, confirmedAt, source, ...same } = before;
      rows.push(same);
      continue;
    }
    const full = { text: '', team: '', ...job, ...(job.details && await job.details(reader, board)) };
    const { out, ...facts } = judge({ ...full, location: full.location || '', known }, now);
    if (out) continue;
    rows.push({
      _id,
      kind: 'company',
      title: clean(job.title, 160),
      organisation,
      ...facts,
      mode: full.mode === 'onsite' && rules.saysHybrid(full.text) ? 'hybrid' : full.mode,
      location: placeOf(facts.india ? rules.placeInIndia(full.location) : full.location),
      pay: clean(full.pay || payOf(full.text), 160),
      eligibility: eligibilityOf(job.title, full.text),
      postedAt: date(full.postedAt),
      deadline: date(full.deadline),
      url: job.url,
      version: job.version,
    });
  }
  return rows;
}

// ---------- AICTE's National Internship Portal ----------

const PORTAL = 'https://internship.aicte-india.org';
const PORTAL_PAGE = 60; // the most it gives at once
const PER_EMPLOYER = 5; // a few employers post hundreds of near-identical listings
const MODES = { Remote: 'remote', Hybrid: 'hybrid', Onsite: 'onsite' };
// "B.Tech., B.E., Equivalent, Computer Science…" in full words, cut between two of them.
const DEGREE_LIST = /\bb\.?\s?(?:tech|e)\b/i;
function degreesAsText(degrees, max = 160) {
  const list = clean(degrees.join(', '), 2000).replace(/B\.Tech\.?, B\.E\.?, Equivalent/i, 'B.Tech / B.E. or equivalent').replace(/\bBa\b/g, 'BA').split(', ');
  const shown = [];
  for (const item of list) if (shown.join(', ').length + item.length < max) shown.push(item); else break;
  return shown.join(', ') + (shown.length < list.length ? ' and others' : '');
}
const endOfDay = (day) => (/^\d{4}-\d\d-\d\d/.test(day || '') ? date(`${day.slice(0, 10)}T23:59:59Z`) : undefined);

async function readPortal({ name }, reader, { now }) {
  const items = [];
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const data = await reader.getJson(`${PORTAL}/api/v1/catalogue/internships?sort=newest&pageSize=${PORTAL_PAGE}&page=${page}`);
    if (!data.items?.length || !data.total) throw new Error('The portal lists nothing');
    pages = Math.min(Math.ceil(data.total / PORTAL_PAGE), 60);
    items.push(...data.items);
  }

  const reasons = [];
  const rows = [];
  const textOf = (item) => [item.description, ...(item.responsibilities || []), ...(item.perks || [])].filter(Boolean).join('\n');
  const employer = (item) => clean(item.organization).toLowerCase();
  const sellers = new Set(items.filter((item) => rules.chargesFee(textOf(item))).map(employer));
  for (const item of new Map(items.map((one) => [one.id, one])).values()) {
    const text = textOf(item);
    const degrees = item.eligibility || [];
    const mode = MODES[item.mode];
    const { out, ...facts } = judge({ title: item.title, text, degrees, skills: item.skills || [], location: `${item.location}, India`, mode }, now);
    const deadline = endOfDay(item.deadline);
    const reason = out || (sellers.has(employer(item)) && 'from an employer that charges students a fee')
      || ((!mode || item.isOpen === false || (deadline && deadline < now)) && 'closed');
    if (reason) {
      reasons.push(reason);
      continue;
    }
    const nationwide = /\bpan india\b/i.test(item.location);
    rows.push({
      _id: `${name}:${item.id}`,
      kind: 'portal',
      title: clean(String(item.title).replace(/[\s–-]*https?:\/\/\S+/g, ''), 160),
      organisation: clean(item.organization, 120),
      ...facts,
      mode,
      location: mode === 'remote' || (nationwide && !item.state) ? 'Anywhere in India' : placeOf(nationwide ? item.state : item.location),
      // "₹1 / month" is a blank form, not a stipend.
      pay: item.stipend > 0 && item.stipend < 500 ? '' : clean(item.stipendDisplay, 60),
      // Without BTech on its list of degrees, the sentence that lets undergraduates in says more.
      eligibility: (!DEGREE_LIST.test(degrees.join()) && clean(rules.sentences(text).find((line) => /\bundergraduate|\bb\.?\s?tech\b/i.test(line)), 200)) || degreesAsText(degrees) || eligibilityOf(item.title, text),
      postedAt: endOfDay(item.postedDate),
      // Some closing dates are years or centuries away: not real ones.
      deadline: deadline - now < 366 * DAY ? deadline : undefined,
      url: `${PORTAL}/internships/${item.id}`,
      paid: item.stipend >= 500,
    });
  }

  // For one employer: paid ones first, then one of each kind of work, then the newest.
  const kept = [];
  for (const group of groupBy(withoutDuplicates(rows), (row) => row.organisation.toLowerCase()).values()) {
    const seen = new Map();
    const nth = new Map(group.map((row) => {
      const field = row.fields.join();
      seen.set(field, (seen.get(field) || 0) + 1);
      return [row, seen.get(field)];
    }));
    kept.push(...group.sort((a, b) => b.paid - a.paid || nth.get(a) - nth.get(b)).slice(0, PER_EMPLOYER));
  }
  for (let n = rows.length - kept.length; n > 0; n -= 1) reasons.push(`more than ${PER_EMPLOYER} from one employer, or repeated`);
  return Object.assign(kept.map(({ paid, ...row }) => row), { note: tally(items.length, kept.length, reasons) });
}

// ---------- Official programme pages ----------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
const DATE = `\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH},?\\s+\\d{4}|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{4}`;
// For a page whose wording for this round isn't known yet.
const ANY_DEADLINE = /(?:last date|deadline|closing date|apply (?:by|before|until))[^.\n]{0,100}?(DATE)/gi;

// The end of the day written as "15th January 2027", "April 15, 2027" or "21/01/2027".
function parseDay(text) {
  const words = String(text).toLowerCase();
  const numbers = (words.match(/\d+/g) || []).map(Number);
  const year = numbers.at(-1);
  const named = words.match(/[a-z]{3,}/g)?.map((word) => MONTHS.indexOf(word.slice(0, 3))).find((i) => i >= 0);
  const day = numbers[0];
  const month = named ?? numbers[1] - 1;
  const parsed = new Date(Date.UTC(year, month, day, 23, 59, 59));
  return parsed.getUTCDate() === day && parsed.getUTCMonth() === month ? parsed : undefined;
}

function readProgrammeText(programme, text, now) {
  if (!programme.about.test(text)) throw new Error('The page no longer describes this programme');
  const pattern = programme.deadline || ANY_DEADLINE;
  const finder = new RegExp(pattern.source.replace('DATE', DATE), [...new Set(`${pattern.flags}gi`)].join(''));
  const deadlines = [...text.matchAll(finder)].map((match) => parseDay(match[1])).filter(Boolean).sort((a, b) => a - b);
  const deadline = deadlines.find((day) => day >= now);
  const words = (expression) => clean(expression && text.match(expression)?.[0], 220);

  let note = '';
  if (!deadline) {
    note = words(programme.soon) || words(programme.open);
    if (!note && deadlines.length) return []; // this round is closed
    if (!note) throw new Error('The page does not say if applications are open');
  } else if (programme.opensBefore && deadline - now > programme.opensBefore * DAY) {
    return []; // the next round hasn't opened
  }
  return [{
    _id: `programme:${programme.id}`,
    kind: 'programme',
    title: programme.title,
    organisation: programme.organisation,
    fields: programme.fields,
    location: programme.location,
    india: rules.isIndia(programme.location),
    mode: programme.mode || 'onsite',
    ...rules.yearsIn(words(programme.eligibility)),
    pay: programme.unpaid?.test(text) ? 'No stipend' : clean(programme.pay && text.match(programme.pay)?.[1], 160),
    eligibility: words(programme.eligibility),
    deadline,
    note,
    url: programme.pages[0],
  }];
}

async function readProgramme({ programme }, reader, { now }) {
  const pages = [];
  for (const page of programme.pages) pages.push(htmlToText(await reader.getText(page)));
  return readProgrammeText(programme, pages.join('\n'), now);
}

// ---------- Sync ----------

const sourcesOf = (companies, programmes, portal) => [
  ...(portal ? [{ name: 'portal:aicte', url: PORTAL, read: readPortal }] : []),
  ...Object.entries(companies).flatMap(([type, list]) => list.map(([board, organisation, known]) => ({
    name: `${type}:${board}`, url: BOARDS[type].url(board), type, board, organisation, known, read: readBoard,
  }))),
  ...programmes.map((programme) => ({ name: `programme:${programme.id}`, url: programme.pages[0], programme, read: readProgramme })),
];

// A source that fails keeps the listings it had.
async function syncInternships(reader, { companies = COMPANIES, programmes = PROGRAMMES, portal = true, now = new Date() } = {}) {
  const sources = sourcesOf(companies, programmes, portal);
  const results = await Promise.all(sources.map(async (source) => {
    const result = { name: source.name, url: source.url, ok: true, count: 0 };
    try {
      const rows = await source.read(source, reader, { now });
      if (rows.length) {
        await Internship.bulkWrite(rows.map(({ _id, ...row }) => ({
          updateOne: { filter: { _id }, update: { $set: { ...row, deadline: row.deadline ?? null, source: source.name, confirmedAt: now }, $setOnInsert: { firstSeenAt: now } }, upsert: true },
        })), { ordered: false });
      }
      await Internship.deleteMany({ source: source.name, _id: { $nin: rows.map((row) => row._id) } });
      result.count = rows.length;
      if (rows.note) result.notes = [rows.note];
    } catch (error) {
      Object.assign(result, { ok: false, error: String(error.cause?.code || error.message).slice(0, 200) });
    }
    return result;
  }));
  // Companies and programmes taken off the lists.
  await Internship.deleteMany({ source: { $nin: sources.map((source) => source.name) } });
  return results;
}

// The same job is sometimes posted more than once: keep the newest.
function withoutDuplicates(rows) {
  const plain = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const seen = new Set();
  return [...rows].sort((a, b) => (b.postedAt || 0) - (a.postedAt || 0)).filter((row) => {
    const keys = [row.url, [row.organisation, row.title, row.location].map(plain).join('|')];
    if (keys.some((key) => seen.has(key))) return false;
    keys.forEach((key) => seen.add(key));
    return true;
  });
}

// At least 9 in 10 are for India. The rest are remote jobs abroad whose own
// listing accepts people in India, so an office job abroad is never shown.
function forIndia(rows) {
  const india = rows.filter((row) => row.india);
  const abroad = rows.filter((row) => !row.india && row.mode === 'remote');
  return [...india, ...abroad.slice(0, Math.floor(india.length / 9))];
}

async function listInternships({ now = new Date() } = {}) {
  const rows = await Internship.find({
    confirmedAt: { $gte: new Date(now - KEEP_DAYS * DAY) },
    $or: [{ deadline: null }, { deadline: { $gte: now } }],
  }).lean();
  return forIndia(withoutDuplicates(rows)).map(({ _id, kind, title, organisation, fields, location, india, mode, years, batches, pay, eligibility, postedAt, deadline, note, url, firstSeenAt, confirmedAt }) => ({
    id: _id, kind, title, organisation, fields, location, india, mode, years: rules.yearsOfStudy({ years, batches }, now), pay, eligibility, postedAt, deadline, note, url, firstSeenAt, confirmedAt,
  }));
}

module.exports = { forIndia, judge, listInternships, parseDay, readProgrammeText, syncInternships, withoutDuplicates };
