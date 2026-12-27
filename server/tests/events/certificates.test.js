// Event certificates: who gets one, checking, correcting and withdrawing.
const { run, start } = require('./helpers');

run(async () => {
  const t = await start([['/api/events', 'routes/eventDayRoutes'], ['/api/events', 'routes/eventRoutes']]);
  const { add, call, check, goTo, ids, load } = t;
  const Notification = load('models/Notification');
  const Certificate = load('models/EventCertificate');

  await add('Admin', 'admin', { name: 'Ada', email: 'ada@x.com', role: 'admin' });
  for (const [key, name] of [['asha', 'Asha Das'], ['bimal', 'অর্ণব কুমার দে'], ['chitra', 'Chitra Roy']]) await add('User', key, { name, username: key, email: `${key}@x.com`, role: 'user' }); // eslint-disable-line no-await-in-loop
  await add('Event', 'git', { title: 'Git Workshop', slug: 'git', category: 'Workshop', description: 'x', status: 'published', date: new Date('2027-01-20T14:00:00+05:30'), endDate: new Date('2027-01-20T16:00:00+05:30') });
  const url = `/events/admin/${ids.git}/certificates`;
  const mark = async (who, status) => { await call('POST', `/events/${ids.git}/register`, {}, who); return call('PATCH', `/events/admin/${ids.git}/attendance/${ids[who]}`, { status }, 'admin'); };

  goTo('2027-01-20T15:00:00+05:30');
  await mark('asha', 'present');
  await mark('bimal', 'present');
  await mark('chitra', 'absent');
  check('not before the event is over', (await call('POST', url, {}, 'admin')).status === 409 && (await call('GET', url, null, 'admin')).data.over === false);
  goTo('2027-01-20T17:00:00+05:30');
  check('members can’t issue', (await call('POST', url, {}, 'asha')).status === 403 && (await call('GET', url, null, 'asha')).status === 403);
  const before = (await call('GET', url, null, 'admin')).data;
  check('two are waiting', before.waiting === 2 && before.attended === 2 && before.over, before);

  const [one, two] = await Promise.all([call('POST', url, {}, 'admin'), call('POST', url, {}, 'admin')]);
  check('one each, also when two admins press at once', one.data.issued + two.data.issued === 2 && (await Certificate.countDocuments()) === 2, [one, two]);
  check('nobody absent gets one', !(await Certificate.exists({ user: ids.chitra })));
  check('each is told once', (await Notification.countDocuments({ type: 'certificate' })) === 2 && (await Notification.countDocuments({ type: 'certificate', user: ids.asha })) === 1);
  check('pressing again gives none', (await call('POST', url, {}, 'admin')).data.issued === 0);

  const { code } = (await call('GET', '/events/my-certificates', null, 'asha')).data.certificates[0];
  const open = await call('GET', `/events/certificates/${code.toLowerCase()}`);
  check('anyone can check it', open.status === 200 && open.data.name === 'Asha Das' && open.data.title === 'Git Workshop', open);
  check('without private details', !JSON.stringify(open.data).includes('@') && !JSON.stringify(open.data).includes(ids.asha));
  check('wrong codes', (await call('GET', '/events/certificates/EV-22222-22222')).status === 404 && (await call('GET', '/events/certificates/x')).status === 404);
  check('shown on their profile', (await call('GET', '/events/certificates/member/bimal', null, 'asha')).data.certificates[0].name === 'অর্ণব কুমার দে' && (await call('GET', '/events/certificates/member/nobody', null, 'asha')).data.certificates.length === 0);
  check('profiles need sign-in', (await call('GET', '/events/certificates/member/bimal')).status === 401);

  const change = (body, who = 'admin') => call('PATCH', `/events/admin/certificates/${code}`, body, who);
  check('members can’t change one', (await change({ name: 'X' }, 'asha')).status === 403);
  check('bad changes', (await change({ name: '  ' })).status === 400 && (await change({ name: { a: 1 } })).status === 400 && (await change({ withdrawn: 'yes' })).status === 400);
  check('a name can be corrected', (await change({ name: '  Asha   Rani Das ' })).status === 200 && (await call('GET', `/events/certificates/${code}`)).data.name === 'Asha Rani Das');
  await change({ withdrawn: true });
  const gone = await call('GET', `/events/certificates/${code}`);
  check('withdrawn: says so, without the name', gone.status === 410 && !JSON.stringify(gone.data).includes('Asha'), gone);
  check('and off their profile', (await call('GET', '/events/my-certificates', null, 'asha')).data.certificates.length === 0);
  check('issuing again doesn’t bring it back', (await call('POST', url, {}, 'admin')).data.issued === 0 && (await call('GET', `/events/certificates/${code}`)).status === 410);
  await change({ withdrawn: false });
  check('but an admin can', (await call('GET', `/events/certificates/${code}`)).status === 200);

  await mark('asha', 'absent');
  const list = (await call('GET', url, null, 'admin')).data;
  check('the list points out someone now absent', list.certificates.find((c) => c.code === code).attended === false && list.attended === 1, list);
  await mark('chitra', 'present');
  check('someone marked later gets theirs', (await call('POST', url, {}, 'admin')).data.issued === 1);

  await call('DELETE', `/events/${ids.git}`, null, 'admin');
  check('certificates outlive the event', (await call('GET', `/events/certificates/${code}`)).status === 200 && (await change({ name: 'Asha Das' })).status === 200);
  await t.finish();
});
