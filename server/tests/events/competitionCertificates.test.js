// Certificates from a results board, and the design of a program's certificates.
const { run, start } = require('./helpers');

run(async () => {
  const t = await start([['/api/events', 'routes/eventDayRoutes'], ['/api/results', 'routes/resultRoutes'], ['/api/share', 'routes/shareRoutes']]);
  const { add, call, check, ids, load } = t;
  const Notification = load('models/Notification');

  await add('Admin', 'admin', { name: 'Ada', email: 'ada@x.com', role: 'admin' });
  for (const [key, name] of [['asha', 'Asha Das'], ['bimal', 'Bimal Roy'], ['chitra', 'Chitra Roy'], ['dev', 'Dev Paul'], ['esha', 'Esha Sen']]) await add('User', key, { name, username: key, email: `${key}@x.com`, role: 'user' }); // eslint-disable-line no-await-in-loop
  await add('User', 'org', { name: 'Omar', username: 'omar', email: 'omar@x.com', role: 'user', staffRoles: ['hackathon-organizer'] });

  const entry = (name, identities, marks, more = {}) => ({ name, identities, scores: { m: marks }, ...more });
  const board = {
    title: 'Winter Build: Results', category: 'hackathon', heldOn: '2027-01-20', criteria: [{ key: 'm', name: 'Marks', maxMarks: 100 }], summary: '<p>Good</p>',
    entries: [
      entry('Snow Coders', ['asha', 'bimal'], 90, { members: ['Asha Das', 'Bimal Roy'] }),
      entry('Chitra Roy', ['chitra'], 80, { award: 'Best design' }),
      entry('Third', [], 70),
      entry('Dev Paul', ['dev'], 10),
      entry('Again', ['asha'], 5),
      entry('Esha Sen', ['esha'], 0, { status: 'absent' }),
    ],
  };
  const made = await call('POST', '/results/admin', board, 'org');
  check('an organiser can save a results board', made.status === 201, made);
  const url = `/results/admin/${made.data.id}/certificates`;
  check('not before it is published', (await call('POST', url, {}, 'org')).status === 409);
  await call('POST', `/results/admin/${made.data.id}/publish`, { publish: true, notify: false }, 'org');
  check('members can’t', (await call('GET', url, null, 'asha')).status === 403 && (await call('POST', url, {}, 'asha')).status === 403 && (await call('PUT', `${url}/design`, {}, 'asha')).status === 403);

  const before = (await call('GET', url, null, 'org')).data;
  check('counts: four people, three winners, one without an account', before.attended === 4 && before.waiting === 4 && before.waitingWinners === 3 && before.unlinked === 1, before);
  check('the title loses "Results"', before.event.title === 'Winter Build');
  const winners = await call('POST', url, { winnersOnly: true }, 'org');
  check('winners only', winners.data.issued === 3 && winners.data.waiting === 1 && winners.data.waitingWinners === 0, winners);
  const [one, two] = await Promise.all([call('POST', url, {}, 'org'), call('POST', url, {}, 'org')]);
  check('then the rest, once', one.data.issued + two.data.issued === 1);
  const list = (await call('GET', url, null, 'org')).data.certificates;
  const of = (name) => list.find((c) => c.name === name);
  check('awards', of('Asha Das').award === '1st place' && of('Bimal Roy').award === '1st place' && of('Chitra Roy').award === 'Best design' && of('Dev Paul').award === 'Participant' && !of('Esha Sen'), list);
  check('team names', of('Asha Das').team === 'Snow Coders' && of('Chitra Roy').team === '');
  check('told what they won', (await Notification.findOne({ user: ids.asha, type: 'certificate' }).lean()).body.startsWith('1st place, Winter Build.'));

  const { code } = of('Asha Das');
  const open = (who) => call('GET', `/events/certificates/${code}`, null, who);
  check('anyone can check it', (await open()).data.award === '1st place' && (await open()).data.mine === false);
  check('it knows its owner', (await open('asha')).data.mine === true && (await open('bimal')).data.mine === false);
  check('nothing private', !JSON.stringify((await open()).data).includes('@') && !JSON.stringify((await open()).data).includes(ids.asha));

  const change = (body, who = 'org') => call('PATCH', `/results/admin/certificates/${code}`, body, who);
  check('an award can be changed', (await change({ award: ' Winner ' })).data.certificates.find((c) => c.code === code).awardNow === '1st place' && (await open()).data.award === 'Winner');
  check('bad awards', (await change({ award: { a: 1 } })).status === 400 && (await change({ award: 'x'.repeat(81) })).status === 400);
  check('event admins’ route doesn’t reach it, and members can’t', (await call('PATCH', `/events/admin/certificates/${code}`, { award: 'X' }, 'admin')).status === 404 && (await change({ award: 'X' }, 'asha')).status === 403);

  // ---------- the design ----------
  const picture = `data:image/webp;base64,${'A'.repeat(400)}`;
  const design = { layout: 'banner', accent: '#0A7D5A', heading: '', title: 'Winter Build 2027', text: 'a two-day hackathon', logo: picture, signatures: [{ name: ' Dr. A  Sen ', role: 'Principal', image: picture }] };
  const save = (more = {}, who = 'org') => call('PUT', `${url}/design`, { ...design, ...more }, who);
  const saved = await save();
  check('a design is saved', saved.status === 200 && saved.data.design.signatures[0].name === 'Dr. A Sen' && saved.data.design.accent === '#0a7d5a', saved);
  check('and reaches certificates already issued', (await open()).data.design.layout === 'banner' && (await open()).data.title === 'Winter Build 2027');
  check('also in lists', (await call('GET', '/events/my-certificates', null, 'asha')).data.certificates[0].title === 'Winter Build 2027');
  const bad = await Promise.all([save({ layout: 'x' }), save({ accent: 'red' }), save({ accent: '#fff;x' }), save({ signatures: [{ name: ' ' }] }), save({ signatures: Array(4).fill({ name: 'A' }) }), save({ logo: 'https://x.com/a.png' }), save({ logo: 'data:image/svg+xml;base64,AAAA' }), save({ logo: `data:image/png;base64,${'A'.repeat(30000)}` })]);
  check('bad designs', bad.every((r) => r.status === 400), bad.map((r) => r.status));
  const full = `data:image/webp;base64,${'A'.repeat(21900)}`;
  check('four full-size pictures fit in one request', (await save({ logo: full, signatures: [1, 2, 3].map((n) => ({ name: `S${n}`, role: 'x', image: full })) })).status === 200);
  await add('Event', 'git', { title: 'Git Workshop', slug: 'git', category: 'Workshop', description: 'x', status: 'published', date: new Date('2026-01-20T14:00:00+05:30') });
  const other = (await call('GET', `/events/admin/${ids.git}/certificates`, null, 'admin')).data;
  check('the next program can start from it, without its wording', other.design === null && other.previousDesign.layout === 'banner' && other.previousDesign.title === '' && other.previousDesign.signatures.length === 3, other);
  check('events have designs too', (await call('PUT', `/events/admin/${ids.git}/certificates/design`, { ...design, title: '' }, 'admin')).data.design.layout === 'banner');

  const meta = (await call('GET', `/share?path=/certificate/${code}`)).data;
  check('link preview', meta.title.startsWith('Asha Das: Winter Build 2027') && meta.description.startsWith('Winner.') && meta.image.endsWith('/share/certificate.jpg'), meta);
  await change({ withdrawn: true });
  check('no name in the preview once withdrawn', !JSON.stringify((await call('GET', `/share?path=/certificate/${code}`)).data).includes('Asha'));

  // Marks that are private stay private.
  const quiet = await call('POST', '/results/admin', { ...board, title: 'Quiet quiz', category: 'quiz', visibility: 'private', entries: [entry('Asha', ['asha'], 90), entry('Bimal', ['bimal'], 80, { status: 'qualified' }), entry('Dev', ['dev'], 70, { status: 'winner' })] }, 'org');
  await call('POST', `/results/admin/${quiet.data.id}/publish`, { publish: true, notify: false }, 'org');
  const awards = (await call('POST', `/results/admin/${quiet.data.id}/certificates`, {}, 'org')).data.certificates.map((c) => c.award);
  check('a private board gives away no ranks', awards.join() === 'Participant,Participant,Winner', awards);

  await call('DELETE', `/results/admin/${made.data.id}`, null, 'org');
  check('certificates outlive the board', (await change({ withdrawn: false })).status === 200 && (await open()).status === 200);
  await t.finish();
});
