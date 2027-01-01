// Internships & Professors: what is kept, dates, robots.txt, and that a source
// which fails or comes back empty never wipes good data.
// Usage (from server/): npm run test:opportunities
const { run, start } = require('../events/helpers');

const page = (body, { status = 200, type = 'text/html' } = {}) => new Response(body, { status, headers: { 'content-type': type } });
const json = (data) => page(JSON.stringify(data), { type: 'application/json' });

run(async () => {
  const { call, check, finish, load } = await start([['/api/opportunities', 'routes/opportunityRoutes']]);
  const { createReader, htmlToText, isAllowed, parseRobots } = load('utils/politeFetch');
  const { fieldsOf, isPastRound, parseDay, readProgrammeText } = load('utils/internships');
  const { checkPerson } = load('utils/professors');
  const { refresh, isDue } = load('utils/opportunities');
  const { Internship, ProfessorCheck, OpportunityRefresh } = load('models/Opportunity');
  const COMPANIES = load('data/internshipCompanies');
  const PROGRAMMES = load('data/internshipProgrammes');
  const PEOPLE = load('data/professors.json');

  // ---------- reading politely ----------
  const robots = parseRobots('User-agent: *\nDisallow: /private\nAllow: /private/open\nCrawl-delay: 2\n\nUser-agent: GPTbot\nDisallow: /');
  check('robots.txt: the * group counts, others don’t', isAllowed(robots.rules, '/faculty') && !isAllowed(robots.rules, '/private/x') && robots.delay === 2000);
  check('robots.txt: the longer rule wins', isAllowed(robots.rules, '/private/open/1'));
  check('robots.txt: a group for us replaces *', !isAllowed(parseRobots('User-agent: *\nAllow: /\nUser-agent: StudentOpportunitiesBot\nDisallow: /').rules, '/x'));
  check('dates hidden in comments are not read', !htmlToText('<p>Apply</p><!-- Last date: 2 January 2012 --><script>x</script>').includes('2012'));

  // ---------- what counts ----------
  check('fields come from the title', fieldsOf('Machine Learning Intern').join() === 'AI' && fieldsOf('ASIC Design Verification Intern').includes('ECE') && fieldsOf('Power Electronics Intern').join() === 'EE' && fieldsOf('Software Engineer Intern').join() === 'CSE');
  check('other departments are left out', ['HR Intern', 'Talent Acquisition Intern - IT Recruitment', 'Product Management Intern', 'Sales Analytics Intern'].every((title) => !fieldsOf(title, 'Engineering').length));
  check('an unclear title uses its company’s field, or its team', fieldsOf('Research Internship', '', 'AI').join() === 'AI' && fieldsOf('Intern', 'Hardware').join() === 'ECE' && !fieldsOf('Intern', 'Finance').length);
  const now = new Date('2027-01-02T06:00:00Z');
  check('last year’s rounds are over', isPastRound('Summer 2026 Intern', now) && !isPastRound('Summer 2027 Intern', now) && !isPastRound('Intern', now));
  check('dates as official pages write them', ['15th January 2027', 'January 15, 2027', '15/01/2027', '15 January, 2027'].every((text) => parseDay(text)?.toISOString().startsWith('2027-01-15')) && !parseDay('31 February 2027'));

  const srfp = { id: 'x', title: 'Fellowship', organisation: 'Institute', fields: ['AI'], location: 'Bengaluru, India', pages: ['https://x.test/'], about: /Fellowship/, deadline: /Last date: (DATE)/g, soon: /will open soon/ };
  check('a programme shows its next deadline', readProgrammeText(srfp, 'Fellowship\nLast date: 1 June 2026\nLast date: 15 January 2027', now)[0].deadline.toISOString().startsWith('2027-01-15'));
  check('a past deadline closes it', readProgrammeText(srfp, 'Fellowship\nLast date: 1 June 2026', now).length === 0);
  const soon = readProgrammeText(srfp, 'Fellowship\nApplications will open soon', now)[0];
  check('no date on the page, none shown', !soon.deadline && soon.note === 'will open soon');
  const throws = (text) => { try { readProgrammeText(srfp, text, now); return false; } catch { return true; } };
  check('a page that changed is a failure, not a closed round', throws('Fellowship') && throws('Welcome'));

  // ---------- refreshing ----------
  const sites = {};
  const fetchImpl = async (url) => {
    const { origin, pathname } = new URL(url);
    if (pathname === '/robots.txt') return sites[origin]?.robots ? page(sites[origin].robots) : page('', { status: 404 });
    const answer = sites[origin]?.[pathname];
    return answer ? answer() : page('', { status: 404 });
  };
  const reader = () => createReader({ fetchImpl, pause: 0, retryAfter: 0 });
  const job = (id, title, extra) => ({ id, title, location: { name: 'Bengaluru, India' }, first_published: '2026-12-20T00:00:00Z', updated_at: 'v1', absolute_url: `https://jobs.test/${id}`, application_deadline: null, ...extra });
  const details = (text) => () => json({ content: text, departments: [{ name: 'Engineering' }], pay_input_ranges: [{ min_cents: 5000000, max_cents: 6000000, currency_type: 'INR' }] });
  const gh = 'https://boards-api.greenhouse.io';
  sites[gh] = {
    '/v1/boards/acme/jobs': () => json({ jobs: [job(1, 'Software Engineer Intern'), job(2, 'Software Engineer Intern', { first_published: '2026-12-01T00:00:00Z' }), job(3, 'HR Intern'), job(6, 'High School Internship, Software Engineering'), job(4, 'Software Engineer'), job(5, 'ML Intern', { application_deadline: '2020-01-01T00:00:00Z' })] }),
    ...Object.fromEntries([1, 2, 5].map((id) => [`/v1/boards/acme/jobs/${id}`, details('&lt;p&gt;You are currently pursuing a B.Tech degree.&lt;/p&gt;')])),
  };
  sites['https://x.test'] = { '/': () => page('<h1>Fellowship</h1><p>Last date: 15 January 2099</p>') };
  const options = { companies: { greenhouse: [['acme', 'Acme']] }, programmes: [srfp] };
  const shown = async () => (await call('GET', '/opportunities/internships')).data;
  check('before the first refresh the list is empty', (await shown()).items.length === 0 && (await shown()).updatedAt === null && await isDue('internships'));

  let sources = await refresh('internships', { reader: reader(), ...options });
  let { items, updatedAt } = await shown();
  const acme = items.filter((x) => x.organisation === 'Acme');
  check('open internships are listed once, without other jobs or closed ones', sources.every((s) => s.ok) && items.length === 2 && acme.length === 1 && acme[0].url === 'https://jobs.test/1', items);
  check('with what the listing states', acme[0].india && acme[0].fields.join() === 'CSE' && acme[0].pay.includes('50,000') && acme[0].eligibility === 'You are currently pursuing a B.Tech degree.', acme[0]);
  check('and when the list was updated', Boolean(updatedAt) && !(await isDue('internships')));

  const board = sites[gh]['/v1/boards/acme/jobs'];
  for (const [label, answer] of [['empty', () => json({ jobs: [] })], ['broken', () => page('oops')], ['down', () => page('', { status: 500 })]]) {
    sites[gh]['/v1/boards/acme/jobs'] = answer;
    sources = await refresh('internships', { reader: reader(), ...options });
    check(`a board that comes back ${label} keeps its listings, and is logged`, (await shown()).items.length === 2 && sources.find((s) => s.name === 'greenhouse:acme').error && sources.find((s) => s.name === 'programme:x').ok, sources);
  }
  const before = (await shown()).updatedAt;
  sites['https://x.test'] = { robots: 'User-agent: *\nDisallow: /', '/': () => page('Fellowship Last date: 15 January 2099') };
  sources = await refresh('internships', { reader: reader(), ...options });
  check('a page robots.txt forbids isn’t read', /robots/.test(sources.find((s) => s.name === 'programme:x').error) && (await shown()).items.length === 2);
  check('"last updated" stays when everything failed', (await shown()).updatedAt === before && (await OpportunityRefresh.findById('internships').lean()).sources.length === 2);

  sites[gh]['/v1/boards/acme/jobs'] = () => json({ jobs: [job(4, 'Software Engineer')] });
  await refresh('internships', { reader: reader(), ...options });
  check('a closed internship goes when its board says so', (await shown()).items.every((x) => x.organisation !== 'Acme'));
  sites[gh]['/v1/boards/acme/jobs'] = board;
  await refresh('internships', { reader: reader(), ...options, companies: {} });
  check('a company taken off the list goes too', await Internship.countDocuments({ organisation: 'Acme' }) === 0);

  // ---------- professors ----------
  const person = (name, title, extra) => ({ name, title, field: 'AI', university: 'U', department: 'D', interests: ['x'], url: 'https://u.test/faculty', checked: '2027-01-02', ...extra });
  check('a name needs its title next to it', checkPerson(person('A. Rao', 'Professor'), 'A.RAO\nProfessor\nB. Sen\nAssistant Professor') === 'ok' && checkPerson(person('C. Das', 'Professor'), 'A. Rao\nProfessor') === 'missing');
  check('a new title is noticed', checkPerson(person('B. Sen', 'Assistant Professor'), 'B. Sen\nAssociate Professor') === 'Associate Professor');
  const people = [person('A. Rao', 'Professor'), person('B. Sen', 'Assistant Professor')];
  const ids = people.map((p) => `U: ${p.name}`);
  const visit = async (html) => {
    sites['https://u.test'] = { '/faculty': () => page(html) };
    return refresh('professors', { reader: reader(), people });
  };
  await visit('<p>A. Rao</p><p>Professor</p><p>B. Sen</p><p>Associate Professor</p>');
  let checks = new Map((await ProfessorCheck.find().lean()).map((c) => [c._id, c]));
  check('the monthly check saves the official title', checks.get(ids[1]).title === 'Associate Professor' && !checks.get(ids[0]).missing);
  sources = await visit('<p>Our new website</p>');
  checks = new Map((await ProfessorCheck.find().lean()).map((c) => [c._id, c]));
  check('a redesigned page hides nobody', !sources[0].ok && ids.every((id) => !checks.get(id).missing));
  await visit('<p>A. Rao</p><p>Professor</p>');
  check('someone who left is taken off', (await ProfessorCheck.findById(ids[1]).lean()).missing === true && !(await ProfessorCheck.findById(ids[0]).lean()).missing);

  // ---------- the lists people edit ----------
  const boards = Object.values(COMPANIES).flat();
  check('companies: a board and a name each, known fields, no repeats', boards.every((row) => row[0] && row[1] && (!row[2] || ['AI', 'CSE', 'ECE', 'EE'].includes(row[2]))) && new Set(boards.map(([b]) => b)).size === boards.length);
  check('programmes: official https pages and known fields', PROGRAMMES.every((p) => p.pages.every((url) => url.startsWith('https://')) && p.fields.every((f) => ['AI', 'CSE', 'ECE', 'EE'].includes(f)) && p.about));
  check('professors: complete, no repeats', PEOPLE.every((p) => p.name && p.title && p.university && p.department && p.interests.length && p.url.startsWith('https://') && /^\d{4}-\d\d-\d\d$/.test(p.checked)) && new Set(PEOPLE.map((p) => p.university + p.name)).size === PEOPLE.length);
  check('professors: at least 10 in each field', ['AI', 'CSE', 'ECE', 'EE'].every((f) => PEOPLE.filter((p) => p.field === f).length >= 10));
  check('and no phone numbers or email addresses', !/@|\+91|\d{6,}/.test(JSON.stringify(PEOPLE)));
  const listed = (await call('GET', '/opportunities/professors')).data;
  check('anyone can read the professors, without signing in', listed.items.length === PEOPLE.length && Boolean(listed.updatedAt) && listed.items[0].checkedAt, listed.items.length);

  await finish();
});
