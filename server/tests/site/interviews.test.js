// Interview experiences: writing, approval, hidden names and helpful marks.
// Usage (from server/): npm run test:interviews
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, ids, load } = await start([['/api/interviews', 'routes/interviewRoutes'], ['/api/search', 'routes/searchRoutes']]);
  const Notification = load('models/Notification');
  const Interview = load('models/InterviewExperience');
  await add('Admin', 'admin', { name: 'Ada', email: 'a@x.com', role: 'admin' });
  for (const k of ['riya', 'dev', 'lead']) await add('User', k, { name: `${k} sen`, username: k, email: `${k}@private.test`, role: 'user', staffRoles: k === 'lead' ? ['admin'] : [] }); // eslint-disable-line no-await-in-loop
  const good = { company: ' Tata  Consultancy Services ', role: 'Ninja', kind: 'placement', year: 2026, result: 'selected', rounds: [{ name: 'Aptitude', about: '60 minutes' }, { name: '', about: '' }, { name: 'Technical', about: 'DBMS\r\nand Java' }], questions: 'What is a join?', tips: 'Practise', anonymous: true };
  const send = (body, who = 'riya') => call('POST', '/interviews', { ...good, ...body }, who);

  // ---------- writing ----------
  check('needs sign-in, and a member account', (await call('GET', '/interviews')).status === 401 && (await call('POST', '/interviews', good)).status === 401 && (await call('POST', '/interviews', good, 'admin')).status === 403);
  const wrong = [{ company: 'x' }, { role: '' }, { kind: 'job' }, { result: 'yes' }, { year: 1990 }, { year: 3000 }, { rounds: [] }, { rounds: 'x' }, { rounds: [{ name: 'HR', about: '' }] }, { rounds: Array(9).fill({ name: 'a', about: 'b' }) }, { rounds: [{ name: 'HR', about: 'x'.repeat(3001) }] }, { tips: 'x'.repeat(3001) }, { company: { $gt: '' } }];
  check('unusable ones are refused', (await Promise.all(wrong.map((w) => call('POST', '/interviews', { ...good, ...w }, 'dev')))).every((r) => r.status === 400 && r.data.message));
  let r = await send();
  const { id } = r.data;
  const saved = await Interview.findById(id).lean();
  check('saved, waiting and tidied', r.status === 201 && saved.status === 'pending' && saved.company === 'Tata Consultancy Services' && saved.rounds.length === 2 && saved.rounds[1].about === 'DBMS\nand Java', saved);
  check('every admin is told, without the writer’s name', await Notification.countDocuments({ type: 'interview', link: '/admin/interviews' }) === 2 && !JSON.stringify(await Notification.find().lean()).includes('riya'));
  check('only the writer can open it', (await call('GET', `/interviews/${id}`, null, 'riya')).data.experience.status === 'pending' && (await call('GET', `/interviews/${id}`, null, 'dev')).status === 404 && !(await call('GET', '/interviews', null, 'dev')).data.total);
  check('it isn’t in search', !(await call('GET', '/search?q=tata', null, 'dev')).data.groups.length);

  // ---------- approval ----------
  check('members can’t approve', (await call('GET', '/interviews/admin', null, 'dev')).status === 403 && (await call('PATCH', `/interviews/admin/${id}`, { status: 'published', edits: 0 }, 'riya')).status === 403);
  r = await call('GET', '/interviews/admin', null, 'admin');
  check('admins see who wrote it', r.data.waiting === 1 && r.data.experiences[0].author.name === 'riya sen' && r.data.experiences[0].anonymous, r.data);
  check('sending back needs a reason', (await call('PATCH', `/interviews/admin/${id}`, { status: 'returned', edits: 0 }, 'admin')).status === 400);
  await call('PATCH', `/interviews/admin/${id}`, { status: 'returned', note: 'Remove the interviewer’s name', edits: 0 }, 'admin');
  check('the writer is told why', (await Notification.findOne({ user: ids.riya, link: `/interviews/${id}/edit` }).lean()).body === 'Remove the interviewer’s name' && (await call('GET', '/interviews/mine', null, 'riya')).data.experiences[0].note !== '');
  check('nobody else can change it', (await call('PUT', `/interviews/${id}`, good, 'dev')).status === 404 && (await call('DELETE', `/interviews/${id}`, null, 'dev')).status === 404);
  await call('PUT', `/interviews/${id}`, { ...good, company: 'TCS' }, 'riya');
  check('an old version can’t be approved', (await call('PATCH', `/interviews/admin/${id}`, { status: 'published', edits: 0 }, 'admin')).status === 409);
  check('a staff admin can approve', (await call('PATCH', `/interviews/admin/${id}`, { status: 'published', edits: 1 }, 'lead')).status === 200);
  check('not twice', (await call('PATCH', `/interviews/admin/${id}`, { status: 'published', edits: 1 }, 'admin')).status === 409 && await Notification.countDocuments({ user: ids.riya, link: `/interviews/${id}` }) === 1);

  // ---------- reading ----------
  r = await call('GET', `/interviews/${id}`, null, 'dev');
  const seen = JSON.stringify([r.data, (await call('GET', '/interviews', null, 'dev')).data, (await call('GET', '/search?q=tcs', null, 'dev')).data]);
  check('a hidden name stays hidden', r.data.experience.author === null && !seen.includes('riya') && !seen.includes(ids.riya) && !('anonymous' in r.data.experience), r.data);
  check('no email address anywhere', !seen.includes('private.test'));
  const second = (await send({ company: 'tcs', kind: 'internship', anonymous: false }, 'dev')).data.id;
  await call('PATCH', `/interviews/admin/${second}`, { status: 'published', edits: 0 }, 'admin');
  r = await call('GET', '/interviews', null, 'riya');
  check('one company however it’s typed', r.data.total === 2 && r.data.companies.length === 1 && r.data.companies[0].count === 2, r.data.companies);
  check('filters', (await call('GET', '/interviews?company=TCS&kind=internship', null, 'riya')).data.experiences.map((x) => x.author?.name).join() === 'dev sen' && !(await call('GET', '/interviews?company=Infosys', null, 'riya')).data.total);
  check('an odd filter is harmless', (await call('GET', '/interviews?company[$ne]=x&page=-4', null, 'riya')).data.total === 2);
  check('found by search', (await call('GET', '/search?q=ninja', null, 'riya')).data.groups.find((g) => g.id === 'interviews').items.length === 2);

  // ---------- helpful ----------
  await Promise.all([1, 2].map(() => call('POST', `/interviews/${id}/helpful`, {}, 'dev')));
  check('helpful counts once each', (await call('GET', `/interviews/${id}`, null, 'dev')).data.experience.helpful === 1);
  check('not for your own', (await call('POST', `/interviews/${id}/helpful`, {}, 'riya')).status === 404);
  check('and can be taken back', (await call('POST', `/interviews/${id}/helpful`, { helpful: false }, 'dev')).data.helpful === 0);

  // ---------- changing and leaving ----------
  await call('PUT', `/interviews/${id}`, { ...good, tips: 'New' }, 'riya');
  check('a changed one is hidden until approved again', (await call('GET', `/interviews/${id}`, null, 'dev')).status === 404 && (await call('GET', '/interviews', null, 'dev')).data.total === 1);
  await send(); await send();
  check('three waiting at most', (await send()).status === 409);
  await call('POST', `/interviews/${second}/helpful`, {}, 'riya');
  await load('utils/interviews').forget(ids.riya);
  check('a deleted account takes its own with it', await Interview.countDocuments() === 1 && (await Interview.findById(second).lean()).helpful.length === 0);
  check('admins can remove one', (await call('DELETE', `/interviews/${second}`, null, 'admin')).data.removed && (await call('GET', '/interviews/nope', null, 'dev')).status === 404);
  await finish();
});
