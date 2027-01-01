// Collects open internships in AI, CSE, ECE and EE from company job boards
// (data/internshipCompanies.js) and official programme pages
// (data/internshipProgrammes.js). Only what a source states is stored.

const COMPANIES = require('../data/internshipCompanies');
const PROGRAMMES = require('../data/internshipProgrammes');
const { Internship } = require('../models/Opportunity');
const { htmlToText } = require('./politeFetch');

const DAY = 86400000;
const KEEP_DAYS = 30; // how long listings of a failing source stay
// Raise this after changing how listings are read, so unchanged ones are read again.
const RULES = 1;

const clean = (value, max = 200) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const date = (value) => {
  const parsed = value ? new Date(value) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined;
};
const webUrl = (value) => (/^https:\/\//i.test(value || '') ? String(value) : '');

// ---------- Is it an internship, and in which field? ----------

const INTERNSHIP = /\b(?:intern|interns|internship|internships|co-?op)\b/i;
// Jobs in other departments, even at an engineering company.
const OTHER_WORK = /\b(?:sales|marketing|talent|recruit\w*|hr|people|human resources|finance|financial|account(?:ing|ant|s)?|audit|tax|legal|counsel|policy|communications|content|brand|community|customer|support|success|operations manager|business|strategy|strategic|partnerships?|procurement|sourcing|supply chain|product manage\w*|product design\w*|ux|ui|graphic|artist|editorial|copywriter|trad(?:er|ing)|compliance|collections|events?|administrative|knowledge management|workplace|facilities|mechanical|civil|chemical|biolog\w*|manufacturing)\b/i;
// Engineering wins over the words above ("Software Engineer, Trading Systems").
const ENGINEERING = /\b(?:software|hardware|firmware|machine learning|data scien\w*|developer|electrical|embedded|fpga|asic|security engineer\w*|forward deployed|research scientist)\b/i;
const FIELDS = {
  AI: /\b(?:ai|a\.i\.|artificial intelligence|machine learning|ml|deep learning|llms?|nlp|natural language|computer vision|reinforcement learning|data scien\w*|robotics|perception|generative|gen.?ai|applied scien\w*)\b/i,
  CSE: /\b(?:software|swe|sde|developer|back-?end|front-?end|full-?stack|infrastructure|platform|cloud|devops|sre|site reliability|systems? (?:engineer\w*|architect\w*)|security|cyber\w*|data engineer\w*|databases?|compilers?|kernel|web|mobile|ios|android|algorithms?|computer science|blockchain|technology|quantitative dev\w*|quantum (?:algorithms|applications|architecture)|forward deployed|member of technical staff|qa engineer\w*|solutions? engineer\w*)\b/i,
  ECE: /\b(?:hardware|asic|fpga|rtl|vlsi|soc|silicon|chips?|semiconductors?|design verification|physical design|dft|analog|mixed.signal|rf|wireless|firmware|embedded|signal processing|signal integrity|photonics?|optical|optics|pcb|antennas?|(?<!power )electronics?|telecom\w*|interconnect|serdes)\b/i,
  EE: /\b(?:electrical|power (?:electronics|systems?|engineer\w*|delivery|integrity)|batter(?:y|ies)|energy|grid|high voltage|motor (?:control|drive)s?|ev charg\w*|inverters?)\b/i,
};

// known: the company's field, for research internships that don't name one.
function fieldsOf(title, team = '', known = '') {
  if (OTHER_WORK.test(title) && !ENGINEERING.test(title)) return [];
  const inTitle = Object.keys(FIELDS).filter((field) => FIELDS[field].test(title));
  if (inTitle.length) return inTitle;
  if (known && /\bresearch\b/i.test(title)) return [known];
  // "Intern" or "Research Intern" says little: look at the team.
  if (OTHER_WORK.test(team)) return [];
  const inTeam = Object.keys(FIELDS).filter((field) => FIELDS[field].test(team));
  return inTeam.length || !/\bengineer(?:ing)?\b/i.test(`${title} ${team}`) ? inTeam : ['CSE'];
}

const FOR_SCHOOLS = /\bhigh.?school\b/i;

// "Summer 2026 Intern" is over once 2027 starts.
function isPastRound(title, now) {
  const years = (title.match(/\b20\d\d\b/g) || []).map(Number);
  return years.length > 0 && Math.max(...years) < now.getFullYear();
}

// ---------- What a listing states ----------

const INDIA = /\b(?:india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|gurgaon|gurugram|noida|new delhi|delhi|kolkata|ahmedabad|gift city|kochi)\b/i;
const isIndia = (location) => INDIA.test(location);

// Some boards give an office code: "US-CA-Campbell-254" is Campbell, US.
const placeOf = (location) => clean(location, 160).replace(/(^|; )([A-Z]{2})-(?:[A-Z]{2}-)?([A-Z][a-z][A-Za-z ]*)-[^;]*/g, '$1$3, $2');

// The first line or sentence that fits, or nothing. "e.g." and "Ph.D." don't end one.
function quote(text, patterns, max = 220) {
  const parts = text.split(/\n|(?<=[.!?;])(?<!\b\w{1,2}\.\w\.)\s+(?=[A-Z•])/).map((part) => part.replace(/^[\s•*·–-]+/, '').trim());
  for (const pattern of patterns) {
    const found = parts.find((part) => part.length >= 12 && part.length <= max && pattern.test(part));
    if (found) return clean(found, max);
  }
  return '';
}

const PHD = /\bph\.?d\b/i;
function eligibilityOf(title, text) {
  // "Co-ops are only for…" is about another kind of placement.
  const found = quote(text.replace(/^.*\bco-?ops? are\b.*$/gim, ''), ELIGIBILITY);
  return PHD.test(title) && !PHD.test(found) ? 'PhD students' : found;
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
      remote: /\bremote\b/i.test(job.location?.name || ''),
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
      remote: job.workplaceType === 'remote' || /\bremote\b/i.test(job.categories?.allLocations?.join(' ') || job.categories?.location || ''),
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
      remote: job.workplaceType === 'Remote' || (!job.workplaceType && job.isRemote === true),
      postedAt: job.publishedAt,
      url: job.jobUrl,
      text: job.descriptionPlain || '',
      pay: job.shouldDisplayCompensationOnJobPostings === false ? '' : job.compensation?.compensationTierSummary,
    })),
  },
};

async function readBoard({ type, board, organisation, known: companyField, name }, reader, { now }) {
  const jobs = BOARDS[type].jobs(await reader.getJson(BOARDS[type].url(board)));
  if (!jobs.length) throw new Error('The board lists no jobs at all');
  const internships = jobs.filter((job) => (INTERNSHIP.test(job.title) || job.intern) && webUrl(job.url)
    && !FOR_SCHOOLS.test(job.title) && !isPastRound(job.title, now) && !(OTHER_WORK.test(job.title) && !ENGINEERING.test(job.title)));
  const known = new Map((await Internship.find({ source: name }).lean()).map((row) => [row._id, row]));

  const rows = [];
  for (const job of internships) {
    const _id = `${name}:${job.id}`;
    const before = known.get(_id);
    const unchanged = job.version && before?.version === job.version;
    const more = unchanged ? null : { ...job, ...(job.details && await job.details(reader, board)) };
    const fields = unchanged ? before.fields : fieldsOf(job.title, more.team, companyField);
    if (!fields.length) continue;
    rows.push({
      _id,
      kind: 'company',
      title: clean(job.title, 160),
      organisation,
      fields,
      location: placeOf(job.location),
      india: isIndia(job.location || ''),
      remote: Boolean(job.remote),
      pay: unchanged ? before.pay : clean(more.pay || payOf(more.text), 160),
      eligibility: unchanged ? before.eligibility : eligibilityOf(job.title, more.text),
      postedAt: date(job.postedAt),
      deadline: date(job.deadline),
      url: job.url,
      version: job.version,
    });
  }
  return rows;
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
    india: isIndia(programme.location),
    remote: false,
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

const sourcesOf = (companies, programmes) => [
  ...Object.entries(companies).flatMap(([type, list]) => list.map(([board, organisation, known]) => ({
    name: `${type}:${board}`, url: BOARDS[type].url(board), type, board, organisation, known, read: readBoard,
  }))),
  ...programmes.map((programme) => ({ name: `programme:${programme.id}`, url: programme.pages[0], programme, read: readProgramme })),
];

// A source that fails keeps the listings it had.
async function syncInternships(reader, { companies = COMPANIES, programmes = PROGRAMMES, now = new Date() } = {}) {
  const sources = sourcesOf(companies, programmes);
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

async function listInternships({ now = new Date() } = {}) {
  const rows = await Internship.find({
    confirmedAt: { $gte: new Date(now - KEEP_DAYS * DAY) },
    $or: [{ deadline: null }, { deadline: { $gte: now } }],
  }).lean();
  return withoutDuplicates(rows).map(({ _id, kind, title, organisation, fields, location, india, remote, pay, eligibility, postedAt, deadline, note, url, firstSeenAt, confirmedAt }) => ({
    id: _id, kind, title, organisation, fields, location, india, remote, pay, eligibility, postedAt, deadline, note, url, firstSeenAt, confirmedAt,
  }));
}

module.exports = { fieldsOf, isPastRound, listInternships, parseDay, readProgrammeText, syncInternships, withoutDuplicates };
