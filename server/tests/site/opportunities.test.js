// Internships & Professors: what is accepted (India, undergraduates, year, work
// mode), search and paging, robots.txt, and that a source which fails or comes
// back empty never wipes good data. Also checks the professors' files.
// Usage (from server/): npm run test:opportunities
const { run, start } = require('../events/helpers');

const page = (body, { status = 200, type = 'text/html' } = {}) => new Response(body, { status, headers: { 'content-type': type } });
const json = (data) => page(JSON.stringify(data), { type: 'application/json' });

run(async () => {
  const { call, check, finish, goTo, load } = await start([['/api/opportunities', 'routes/opportunityRoutes']]);
  const { createReader, htmlToText, isAllowed, parseRobots } = load('utils/politeFetch');
  const { forIndia, judge, parseDay, readProgrammeText } = load('utils/internships');
  const rules = load('utils/internshipRules');
  const { fieldsOf, isPastRound } = rules;
  const { allProfessors, checkPerson, titlesComeFirst } = load('utils/professors');
  const { checkInternships, checkProfessorList, describe } = load('utils/opportunityChecks');
  const { EACH, search } = load('utils/opportunitySearch');
  const faculty = load('utils/facultyPages');
  const { PARTS, refresh, isDue } = load('utils/opportunities');
  const { Internship, ProfessorCheck, OpportunityRefresh } = load('models/Opportunity');
  const COMPANIES = load('data/internshipCompanies');
  const PROGRAMMES = load('data/internshipProgrammes');
  const INSTITUTES = load('data/facultyPages');
  const PEOPLE = allProfessors();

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
  check('other engineering fields count too', fieldsOf('Mechanical Intern').join() === 'ME' && fieldsOf('Civil Engineering Intern').join() === 'CE' && fieldsOf('IoT and Robotics Intern').join() === 'ECE,ROB');
  const now = new Date('2027-01-02T06:00:00Z');
  const yearsOf = (text) => rules.yearsOfStudy(rules.yearsIn(text), now).join();
  for (const [text, years] of [
    ['Students in 2nd year and above can apply', '2,3,4'], ['First, second or third year of B.S./B.E./B.Tech.', '1,2,3'], ['B.Tech - V/VI sem', '3'],
    ['Graduation Year: 2027', '4'], ['B.Tech students graduating in 2028 or 2029', '2,3'], ['Pre-final year students only', '3'],
    ['Third or Final Year of an undergraduate degree, or the First or Second Year of a postgraduate degree', '3,4'],
    ['Placement assistance during your final year', ''], ['You have 1 year of experience', ''], ['Join our January 2027 batch of interns', ''],
  ]) check(`years in "${text}": ${years || 'none'}`, yearsOf(text) === years, yearsOf(text));
  const bar = (title, text, degrees) => rules.notForUndergraduates(title, text, degrees);
  check('a PhD, a master’s, a finished degree or experience isn’t asked of undergraduates', bar('Research Intern, PhD', '') && bar('ML Intern', 'Currently pursuing a PhD in CS') && bar('Intern', 'Pursuing M.Tech or M.S. degree') && bar('Intern', 'Must have completed a Bachelor’s degree') && bar('SDE Intern', 'Minimum 2+ years of professional experience in Java') && bar('Intern', '', ['MCA', 'M.Sc.']));
  check('but "bachelor’s or master’s" and "no experience needed" are fine', !bar('ML Intern', 'Pursuing a Bachelor’s, Master’s or PhD') && !bar('SDE Intern', 'No prior experience needed. Our team has 20 years of experience') && !bar('Intern', '', ['B.Tech.', 'MCA']) && !bar('Intern', 'Fresh graduates and final year students'));
  const ruling = (x) => judge({ text: '', location: 'Pune, India', mode: 'onsite', ...x }, now);
  check('an office job abroad is refused, and a remote one that doesn’t name India', ruling({ title: 'Software Intern', location: 'London, UK' }).out === 'outside India' && ruling({ title: 'Software Intern', location: 'Remote - US', mode: 'remote' }).out === 'outside India');
  check('a remote job abroad open to people in India is accepted', ruling({ title: 'Software Intern', location: 'Remote', mode: 'remote', text: 'Open to candidates based in India.' }).india === false);
  check('a programme that students pay for is refused', /fee/.test(ruling({ title: 'Software Intern', text: 'Internship Fee: 20,000' }).out) && !ruling({ title: 'Software Intern', text: 'No registration fee is charged.' }).out);
  check('work mode as the listing says', rules.modeOf('Remote, India') === 'remote' && rules.modeOf('Hybrid - Pune') === 'hybrid' && rules.modeOf('Pune') === 'onsite' && rules.saysHybrid('This is a hybrid role.') && !rules.saysHybrid('We build hybrid cloud software.'));
  const many = [...Array.from({ length: 18 }, () => ({ india: true, mode: 'onsite' })), ...Array.from({ length: 9 }, () => ({ india: false, mode: 'remote' })), { india: false, mode: 'onsite' }];
  check('at least 90% stay in India, and no office job abroad', forIndia(many).length === 20 && forIndia(many).every((x) => x.india || x.mode === 'remote'));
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
  const fetchImpl = async (url, init) => {
    const { origin, pathname } = new URL(url);
    if (pathname === '/robots.txt') return sites[origin]?.robots ? page(sites[origin].robots) : page('', { status: 404 });
    const answer = sites[origin]?.[pathname];
    return answer ? answer(init, new URL(url)) : page('', { status: 404 });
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
  const options = { companies: { greenhouse: [['acme', 'Acme']] }, programmes: [srfp], portal: false };
  const shown = async () => (await call('GET', '/opportunities/internships')).data;
  check('before the first refresh the list is empty', (await shown()).items.length === 0 && (await shown()).updatedAt === null && await isDue('internships'));

  let sources = await refresh('internships', { reader: reader(), ...options });
  let { items, updatedAt } = await shown();
  const acme = items.filter((x) => x.organisation === 'Acme');
  check('open internships are listed once, without other jobs or closed ones', sources.every((s) => s.ok) && items.length === 2 && acme.length === 1 && acme[0].url === 'https://jobs.test/1', items);
  check('with what the listing states', acme[0].india && acme[0].fields.join() === 'CSE' && acme[0].pay.includes('50,000') && acme[0].eligibility === 'You are currently pursuing a B.Tech degree.', acme[0]);
  check('and when the list was updated', Boolean(updatedAt) && !(await isDue('internships')));

  await refresh('internships', { reader: reader(), ...options });
  check('unchanged listings are kept without being read again', (await shown()).items.length === 2 && (await Internship.findOne({ organisation: 'Acme' }).lean()).confirmedAt > new Date(acme[0].firstSeenAt));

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

  // ---------- AICTE's portal, and Workday ----------
  const listing = (id, extra) => ({ id: String(id), title: `Python Internship ${id}`, organization: `Firm ${id}`, location: 'Pan India', state: 'Pan India', mode: 'Remote', description: 'Build things.', eligibility: ['B.Tech.', 'B.E.', 'Equivalent', 'MCA'], skills: [], postedDate: '2027-01-01', deadline: '2099-05-30', stipend: 5000, stipendDisplay: '₹5,000 / month', isOpen: true, ...extra });
  const offers = [
    listing(1), listing(2, { title: 'HR Internship' }), listing(3, { eligibility: ['MBA'] }), listing(4, { organization: 'Seller', description: 'Internship Fee: 20,000' }), listing(5, { organization: 'Seller' }),
    listing(6, { mode: 'Onsite', location: 'Bangalore, Karnataka', state: 'Karnataka', stipend: 1, stipendDisplay: '₹1 / month', eligibility: [], title: 'Civil Engineering Internship https://firm.test/x' }),
    ...[10, 11, 12, 13, 14, 15, 16].map((id) => listing(id, { organization: 'Mass Poster' })),
  ];
  sites['https://internship.aicte-india.org'] = { '/api/v1/catalogue/internships': (_, url) => json({ total: 61, items: url.searchParams.get('page') === '1' ? offers.slice(0, 8) : offers.slice(8) }) };
  const jobs = [{ title: 'Embedded Software Intern', externalPath: '/job/Pune/Embedded_R1' }, { title: 'Internal Auditor', externalPath: '/job/Pune/Audit_R2' }];
  sites['https://acme.wd1.myworkdayjobs.com'] = {
    '/wday/cxs/acme/Careers/jobs': (init) => {
      const body = JSON.parse(init.body);
      const facets = [{ facetParameter: 'locationCountry', values: [{ descriptor: 'India', id: 'in1' }] }];
      return json(body.appliedFacets.locationCountry ? { total: 2, jobPostings: jobs } : { total: 900, facets, jobPostings: [{ title: 'Intern, London', externalPath: '/job/London/X_R3' }] });
    },
    '/wday/cxs/acme/Careers/job/Pune/Embedded_R1': () => json({ jobPostingInfo: { location: 'Pune', country: { descriptor: 'India' }, jobDescription: '<p>Third year B.Tech students. This is a hybrid role.</p>', startDate: '2027-01-01' } }),
  };
  sources = await refresh('internships', { reader: reader(), companies: { workday: [['acme.wd1/Careers', 'Acme']] }, programmes: [srfp], portal: true });
  items = (await shown()).items;
  const one = (test) => items.find(test);
  check('the portal’s engineering internships for BTech students are read, page by page', sources.every((s) => s.ok || s.name === 'programme:x') && one((x) => x.organisation === 'Firm 1')?.location === 'Anywhere in India' && one((x) => x.organisation === 'Firm 1').eligibility === 'B.Tech / B.E. or equivalent, MCA', [sources, items]);
  check('not HR, MBA-only ones, or any from an employer that charges a fee', !one((x) => ['Firm 2', 'Firm 3', 'Seller'].includes(x.organisation)));
  check('no more than five from one employer', items.filter((x) => x.organisation === 'Mass Poster').length === 5);
  const civil = one((x) => x.organisation === 'Firm 6');
  check('blank-form values are not shown as facts', civil && civil.title === 'Civil Engineering Internship' && civil.location === 'Bengaluru, Karnataka' && !civil.pay && !civil.deadline && !civil.eligibility, civil);
  const workday = one((x) => x.organisation === 'Acme');
  check('Workday: only internships in India, with year and work mode', items.filter((x) => x.organisation === 'Acme').length === 1 && workday.mode === 'hybrid' && workday.years.join() === '3' && workday.url === 'https://acme.wd1.myworkdayjobs.com/Careers/job/Pune/Embedded_R1', workday);
  check('remote ones come first', items.map((x) => x.mode).join().startsWith('remote,remote') && items.at(-1).mode !== 'remote');
  check('filters by mode, year and field, and finds old city names', (await call('GET', '/opportunities/internships?mode=hybrid')).data.found === 1 && (await call('GET', '/opportunities/internships?year=3')).data.found === 1 && (await call('GET', '/opportunities/internships?field=CE&q=bangalore')).data.found === 1);
  const verdict = checkInternships((await PARTS.internships.list()));
  check('the automatic checks pass on this list', verdict.every(({ bad }) => !bad.length), describe(verdict));
  const broken = checkInternships([{ title: 'ML Intern', organisation: 'X', location: 'London', mode: 'onsite', india: false, fields: ['AI'], url: 'a', eligibility: 'Currently pursuing a PhD' }, { title: 'ML Intern', organisation: 'X', location: 'London', mode: 'remote', india: false, fields: ['AI'], url: 'a' }]);
  check('and fail when they should', broken.filter(({ bad }) => bad.length).length === 4, describe(broken));

  // ---------- reading faculty pages ----------
  const list = `<html><body><nav><a href="/x">Faculty</a></nav>${['Asha Rao|Professor', 'Bimal Sen|Assitant Professor', 'Chitra Das|Associate Professor', 'Dev Nair|Visiting Professor'].map((row, i) => { const [who, title] = row.split('|'); return `<div class="card"><h3><a href="/p/${i}">Dr. ${who}</a></h3><p>${title}</p><p>Research Interests: VLSI, Machine Learning</p><p>${i ? `p${i}@u.ac.in` : 'asha [at] u.ac.in'} me@gmail.com</p><p>Mobile: 9876543210</p></div>`; }).join('')}</body></html>`;
  const found = faculty.readPage(list, { url: 'https://u.ac.in/faculty', domain: 'u.ac.in' });
  check('people are read from a page with their own title, even a misspelt one', found.length === 4 && found[1].name === 'Bimal Sen' && found[1].title === 'Assistant Professor' && found[3].irregular, found.map((p) => [p.name, p.title]));
  check('with topics and a link, and no private address or mobile', found[1].interests.join() === 'VLSI,Machine Learning' && found[1].profile === 'https://u.ac.in/p/1' && found[1].email === 'p1@u.ac.in' && found.every((p) => !p.phone && !/gmail/.test(p.email)), found[1]);
  check('an address the page hides stays as the page shows it', found[0].email === 'asha [at] u.ac.in', found[0].email);
  // Parts of pages that are easy to get wrong.
  check('topics without a label are read only when they clearly are topics', String(faculty.looseTopics(['A. Rao', 'Professor', 'CS-604', 'Database Systems, AI for Databases'])) === 'Database Systems,AI for Databases'
    && !faculty.looseTopics(['A. Rao', 'Professor', 'Chair, Networks Committee', 'PhD, Computer Networks, IIT Delhi']).length);
  check('a cut-off list loses its last topic', String(faculty.looseTopics(['A. Rao', 'Professor', 'Algorithms, Databases, Data Struc...'])) === 'Algorithms,Databases');
  check('someone whose card shows another workplace is left out', faculty.worksElsewhere(['A. Rao', 'a.rao@company.com'], 'u.ac.in') && !faculty.worksElsewhere(['A. Rao', 'a.rao@gmail.com'], 'u.ac.in') && !faculty.worksElsewhere(['A. Rao', 'rao@cse.u.ac.in', 'rao@old.edu'], 'u.ac.in') && !faculty.worksElsewhere(['A. Rao'], 'u.ac.in'));
  check('the department comes from beside the name, and mathematics is left out', faculty.departmentFrom(faculty.linesByName(['Department of Civil Engineering', 'A. Rao', 'Assistant Professor, Mathematics', 'Funded by the Department of Electrical Engineering'], 'A. Rao')).field === '');
  const department = (...lines) => faculty.departmentFrom(lines)?.field;
  check('a department is read from its bare name or its code', department('Mechanical Engineering') === 'ME' && department('Electronics & Communications Engineering') === 'ECE' && department('Assistant Professor (ECE)') === 'ECE' && department('Professor (CSE, HCD)') === 'CSE'
    && department('Assistant Professor (Math)') === '' && department('Physics') === '' && department('Professor (HAG)') === undefined && department('Software engineering for robots') === undefined);
  check("a department's own site names it at the top", faculty.departmentOfSite(['Home', 'Department of', 'Civil Engineering', 'A. Rao'])?.field === 'CE' && !faculty.departmentOfSite(['Home', 'A. Rao']));
  check('without departments, engineering is most of what someone lists', faculty.mostlyEngineering(['Formal methods', 'Cloud computing', 'Databases']) && faculty.mostlyEngineering(['Robot motion planning', 'Collision avoidance', 'Task planning'])
    && !faculty.mostlyEngineering(['Development Economics', 'AI and society']) && !faculty.mostlyEngineering(['High energy physics', 'Cosmology']));
  check('names with two titles, and titles over two lines', faculty.nameFrom('Prof. (Dr.) Asha Rao') === 'Asha Rao' && faculty.nameFrom('Dr.-Ing. Asha Rao') === 'Asha Rao' && String(faculty.linesOf('<p>Assistant<br>Professor<br>Grade-II</p>')) === 'Assistant Professor,Grade-II');
  check('a title with a doctorate beside it is a title, a supervisor is not', faculty.titleOnPage(['A. Rao', 'Professor & Director, Ph.D (IIT Delhi)'], 'A. Rao') === 'Professor' && !faculty.titleOnPage(['A. Rao', 'Ph.D under Professor Sen'], 'A. Rao'));
  const tables = ['civil', 'cse'].map((one) => `<h1>Name of Department: ${one} </h1><table>${['Asha', 'Ravi', 'Mina'].map((name) => `<tr><td>Dr. ${name}<br>${one === 'cse' ? 'Rao' : 'Sen'}</td><td>Assistant<br>Professor</td><td>${name.toLowerCase()}@u.ac.in</td></tr>`).join('')}</table>`).join('');
  const inCse = faculty.readPage(tables, { url: 'https://u.ac.in/all', domain: 'u.ac.in', section: ['Name of Department:', 'cse'], name: 'td' });
  check('only the part under one heading is read', String(inCse.map((p) => `${p.name}/${p.title}`)) === 'Asha Rao/Assistant Professor,Ravi Rao/Assistant Professor,Mina Rao/Assistant Professor', inCse);
  const mapped = faculty.readPage('<url><loc>https://u.ac.in/faculty/a-b-rao-2/</loc></url><url><loc>https://u.ac.in/faculty/feed/</loc></url><url><loc>https://u.ac.in/news/x/</loc></url>', { sitemap: '/faculty/(?!feed)([a-z0-9-]+)/$' });
  check('a sitemap gives names and their pages', String(mapped.map((p) => `${p.name} ${p.profile}`)) === 'A B Rao https://u.ac.in/faculty/a-b-rao-2/', mapped);
  const card = (name, job) => `<div class="card"><a href="/p/${name.replace(/\W/g, '')}">Dr. ${name}</a><p>${job}</p><p>${name.split(' ')[0].toLowerCase()}@u.ac.in</p></div>`;
  const staffed = `<ul><li>Former Faculty</li></ul>${card('Asha Rao', 'Professor')}${card('Mina Sen', 'Technical Assistant (SG-I)')}${card('Ravi Das', '– Visiting Faculty')}${card('Om Jain', 'Post Doctoral Fellows')}<h3> Former Faculty </h3>${card('Tara Roy', 'Professor')}`;
  const regular = (options) => faculty.readPage(staffed, { url: 'https://u.ac.in/faculty', domain: 'u.ac.in', ...options }).filter((p) => !p.irregular).map((p) => p.name).join();
  check('technicians, post-docs and visiting or former faculty are not listed as professors', regular({ until: 'Former Faculty' }) === 'Asha Rao' && regular() === 'Asha Rao,Tara Roy', regular());
  check('someone on lien elsewhere has left for now; someone on lien from elsewhere works here', ['Professor (on lien as Director, NIT Warangal)', 'Dr. Asha Rao (On Deputation)', 'On Lien Director, RGUKT', 'Professor, Currently on Deputation as Director, IIT Mandi'].every((line) => faculty.AWAY.test(line)) && !['Professor (on lien from IIT Goa)', 'He was at IIT Tirupati on deputation until 2022'].some((line) => faculty.AWAY.test(line)));
  const twins = faculty.readPage(['one', 'two', 'three', 'four'].map((id) => `<div class="card"><a href="/p/${id}">Dr. ${{ three: 'Mina Sen', four: 'Ravi Das' }[id] || 'Asha Rao'}</a><p>Professor</p></div>`).join(''), { url: 'https://u.ac.in/faculty', domain: 'u.ac.in' });
  check('two people with one name are both kept when each has a page', twins.length === 4, twins);
  const tabs = faculty.pageLines('<p>A. Rao</p><ul><li role="tab" aria-controls="t1">Research</li><li role="tab" aria-controls="t2">Teaching</li></ul><div id="t1"><p>Robotics, Control systems</p></div><div id="t2"><p>CS101</p></div>').lines;
  check("a tab's title is put above its own text", String(faculty.interestsFrom(tabs)) === 'Robotics,Control systems', tabs);
  check('an office number is kept, a mobile number or half a number is not', faculty.officePhone(['Office: +91-731-6603249']) && !faculty.officePhone(['Phone: 98765 43210']) && !faculty.officePhone(['Phone (+91)-660-3275-(Extn: 32']) && !faculty.officePhone(['Contact Mechanics, 34 3789-3803']) && faculty.officePhone(['Contact +91 (0) 482-2202178']) === '+91 (0) 482-2202178');
  const says = (...lines) => faculty.btechEvidence(lines)?.label;
  check('a list of courses is not a list of projects', !says('Courses Taught', 'UG: 1.') && says('UG: 41 (Completed), 06 (Ongoing)') === 'guided');
  check("students' names are not shown, only the heading above them", faculty.btechEvidence(['B. Tech. Projects', '2025-26', 'U22CS035 Asha Rao'])?.quote === 'B. Tech. Projects' && faculty.withoutStudents('B.Tech Projects guided: 25 (Completed)') === 'B.Tech Projects guided: 25 (Completed)' && faculty.withoutStudents('B.Tech Projects: 06 (Ongoing); 1. Asha Rao (2311)') === 'B.Tech Projects: 06 (Ongoing)' && faculty.withoutStudents('Ms. Asha Rao, B.Tech (2020-24), under the supervision of Prof Ravi Das, won an award.') === 'B.Tech (2020-24), under the supervision of Prof Ravi Das, won an award.');
  check('words about BTech students are found', says('Motivated BTech students are welcome to contact me for projects.') === 'open' && says('B.Tech Projects:', '1. Asha Rao, Smart grid, 2024') === 'guided');
  check('a refusal or an empty heading isn’t', !says('Are you a student looking for an internship? I generally do not provide internships.') && !says('B.Tech Projects', 'M.Tech Projects', 'Publications') && !says('I taught a BTech course.'));

  // ---------- professors ----------
  const person = (name, title, extra) => ({ name, title, fields: ['AI'], institute: 'U', group: 'IIT', department: 'D', interests: ['x'], url: 'https://u.test/faculty', source: 'https://u.test/faculty', checked: '2026-12-01', ...extra });
  check('a name needs its title next to it', checkPerson(person('A. Rao', 'Professor'), 'A.RAO\nProfessor\nB. Sen\nAssistant Professor') === 'ok' && checkPerson(person('C. Das', 'Professor'), 'A. Rao\nProfessor') === 'missing');
  check('a new title is noticed', checkPerson(person('B. Sen', 'Assistant Professor'), 'B. Sen\nAssociate Professor') === 'Associate Professor');
  check('a misspelt title is still the same title', checkPerson(person('B. Sen', 'Assistant Professor'), 'B. Sen\nAssitant Professor') === 'ok');
  const titleFirst = 'Professor\nDr. A. Rao\nAssistant Professor\nDr. B. Sen\nAssociate Professor\nDr. C. Das';
  const three = [person('A. Rao', 'Professor'), person('B. Sen', 'Assistant Professor'), person('C. Das', 'Associate Professor')];
  check('on a page with titles before the names, nobody gets the next title', titlesComeFirst(three, titleFirst) && three.every((p) => checkPerson(p, titleFirst, true) === 'ok') && checkPerson({ ...three[0], title: 'Associate Professor' }, titleFirst, true) === 'Professor'
    && !titlesComeFirst(three, 'A. Rao\nProfessor\nB. Sen\nAssistant Professor\nC. Das\nAssociate Professor'));
  check('without a title next to the name, the line that gave it is looked for', checkPerson(person('A. Rao', 'Professor', { proof: 'Professor, U, 2009 to present' }), 'A. Rao\nHead\nProfessor, U, 2009 to present') === 'ok' && checkPerson(person('A. Rao', 'Professor', { proof: 'Professor, U, 2009 to present' }), 'A. Rao\nHead') === 'missing');
  const quote = 'BTech students are welcome to write to me about projects';
  const people = [person('A. Rao', 'Professor', { btech: { label: 'open', quote, url: 'https://u.test/rao' } }), person('B. Sen', 'Assistant Professor')];
  const ids = people.map((p) => `U: ${p.name}`);
  let own = `<p>${quote}.</p><p>${'My research. '.repeat(30)}</p>`;
  const visit = async (html) => {
    sites['https://u.test'] = { '/faculty': () => page(html), '/rao': () => page(own) };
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
  const labelOf = async () => (await PARTS.professors.list({ people }))[0].btech.label;
  check('a BTech label stays while the page still says it', await labelOf() === 'open');
  own = `<p>${'My research. '.repeat(30)}</p>`;
  await visit('<p>A. Rao</p><p>Professor</p>');
  check('and goes when it no longer does', await labelOf() === 'none');

  // ---------- the lists people edit ----------
  const FIELDS = Object.keys(rules.FIELDS);
  const boards = Object.values(COMPANIES).flat();
  check('companies: a board and a name each, known fields, no repeats', boards.every((row) => row[0] && row[1] && (!row[2] || FIELDS.includes(row[2]))) && new Set(boards.map(([b]) => b)).size === boards.length);
  check('programmes: in India, official https pages and known fields', PROGRAMMES.every((p) => p.pages.every((url) => url.startsWith('https://')) && p.fields.every((f) => FIELDS.includes(f)) && p.about && rules.isIndia(p.location)));
  check('institutes: an id, a domain and pages each, no repeats', INSTITUTES.every((x) => x.id && x.name && x.domain && ['IIT', 'NIT', 'IISc', 'IIIT'].includes(x.group) && x.pages.length) && new Set(INSTITUTES.map((x) => x.id)).size === INSTITUTES.length);
  const listChecks = checkProfessorList(PEOPLE);
  const privacy = (email) => checkProfessorList([{ ...PEOPLE[0], institute: 'NITK Surathkal', email }]).find(({ name }) => /private/.test(name)).bad.length;
  check('"undefined" and web addresses are not topics', !faculty.splitTopics('undefined').length && !faculty.splitTopics('Please visit https://u.ac.in/rao').length && faculty.splitTopics('Undefined behaviour in C, Databases').length === 2);
  check('home addresses never become topics', !faculty.splitTopics('Networks; Residence: B1/2; Green Kunj').length && !faculty.splitTopics('Networks, Varanasi-221005').length && faculty.splitTopics('Mobile Computing, Robotics, 802.11 networks').length === 3
    && checkProfessorList([{ ...PEOPLE[0], interests: ['Residence: B1/2'] }]).some(({ name, bad }) => /home addresses/.test(name) && bad.length));
  check('a private address, or one from somewhere else, is caught', privacy('rao@gmail.com') && privacy('rao@notnitk.edu.in') && privacy('rao@iitb.ac.in') && !privacy('rao@nitk.edu.in') && !privacy('rao [at] cse.nitk.ac.in'));
  const moved = ['A', 'B', 'C'].map((institute, i) => ({ name: 'Asha Rao', institute, interests: i < 2 ? ['Robotics', 'Control', 'Drones'] : ['Robotics', 'Poetry', 'VLSI'] }));
  check('someone still on their old institute\'s page is noticed, someone with the same name is not', String(checkProfessorList(moved).find(({ name }) => /two institutes/.test(name)).bad) === 'Asha Rao (B)');
  check(`professors: ${PEOPLE.length}, and every automatic check passes`, listChecks.every(({ bad }) => !bad.length), describe(listChecks));
  check('professors: known fields, and only official titles', PEOPLE.every((p) => p.fields.every((f) => FIELDS.includes(f)) && /^(?:(?:Assistant |Associate )?Professor(?: \(HAG\))?|Faculty member)$/.test(p.title)), PEOPLE.find((p) => !/Professor|Faculty/.test(p.title)));
  await ProfessorCheck.deleteMany({});
  // As on the day after they were collected, whenever this test runs.
  goTo(Date.parse(PEOPLE.map((p) => p.checked).sort().at(-1)) + 86400000);
  const first = (await call('GET', '/opportunities/professors')).data;
  check('anyone can read the professors, a page at a time', first.items.length === EACH && first.all === PEOPLE.length && first.more && first.institutes.length > 10 && Boolean(first.updatedAt), [first.items.length, first.all]);
  const order = { open: 0, guided: 1, none: 2 };
  const everyone = await PARTS.professors.list();
  check('"Open to BTech students" first, then "Has guided", then "Not confirmed"', everyone.every((p, i) => !i || order[everyone[i - 1].btech.label] <= order[p.btech.label]));
  const some = everyone.find((p) => p.interests.length && p.fields[0] === 'ECE');
  check('search by name and by interest, with filters', search('professors', everyone, { q: some.name }).items.some((p) => p.id === some.id) && search('professors', everyone, { q: some.interests[0], field: 'ECE', institute: some.institute }).items.every((p) => p.institute === some.institute && p.fields.includes('ECE')));
  const second = search('professors', everyone, { page: 2 });
  check('the next page goes on where the last one ended', second.items[0].id === everyone[EACH].id && search('professors', everyone, { page: 'x' }).items.length === EACH);

  await finish();
});
