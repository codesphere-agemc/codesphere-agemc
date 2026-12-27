// QR check-in: changing codes, passes, walk-ins, and marks by an organiser.
const { run, start } = require('./helpers');

run(async () => {
  const t = await start([['/api/events', 'routes/eventDayRoutes'], ['/api/events', 'routes/eventRoutes']]);
  const { add, call, check, goTo, ids, load } = t;
  const Attendance = load('models/Attendance');
  const Registration = load('models/Registration');

  await add('Admin', 'admin', { name: 'Ada', email: 'ada@x.com', role: 'admin' });
  for (const key of ['asha', 'bimal', 'chitra', 'dev', 'esha']) await add('User', key, { name: `${key} Das`, username: key, email: `${key}@x.com`, role: 'user' }); // eslint-disable-line no-await-in-loop
  const event = (extra) => ({ title: 'Git Workshop', slug: 'git-workshop', category: 'Workshop', description: 'x', status: 'published', mode: 'In-person', venue: 'Lab 2', date: new Date('2027-01-20T14:00:00+05:30'), endDate: new Date('2027-01-20T16:00:00+05:30'), ...extra });
  await add('Event', 'git', event());
  await add('Event', 'other', event({ slug: 'other' }));
  await add('Event', 'draft', event({ slug: 'draft', status: 'draft' }));
  await add('Event', 'allDay', event({ slug: 'all-day', endDate: null }));

  const screen = async (key = 'git') => (await call('GET', `/events/admin/${ids[key]}/check-in`, null, 'admin')).data;
  const scan = (code, key = 'git') => call('POST', `/events/${ids[key]}/check-in/scan`, { code });
  const enter = (pass, who, key = 'git') => call('POST', `/events/${ids[key]}/check-in`, { pass }, who);

  goTo('2027-01-20T13:00:00+05:30');
  check('no code before it opens', (await screen()).state === 'early' && !(await screen()).code);
  check('scanning early is refused', (await scan('AAAAAAAAAA')).data.reason === 'early');
  check('members can’t open the screen', (await call('GET', `/events/admin/${ids.git}/check-in`, null, 'asha')).status === 403);
  check('guests can’t open the screen', (await call('GET', `/events/admin/${ids.git}/check-in`)).status === 401);
  check('a draft has no check-in', (await screen('draft')).state === 'draft' && (await scan('AAAAAAAAAA', 'draft')).data.reason === 'draft');
  check('a broken id is refused', (await call('POST', '/events/nope/check-in/scan', {})).status === 400);

  await call('POST', `/events/${ids.git}/register`, {}, 'asha');
  goTo('2027-01-20T13:31:00+05:30');
  const first = await screen();
  check('opens half an hour before', first.state === 'open' && /^[2-9A-HJ-NP-Z]{10}$/.test(first.code) && first.refreshIn > 0 && first.refreshIn <= 30000, first);
  check('wrong code', (await scan('AAAAAAAAAA')).data.reason === 'expired' && (await scan()).data.reason === 'expired' && (await scan({ $ne: 1 })).data.reason === 'expired');
  check('a code only opens its own event', (await scan(first.code, 'other')).data.reason === 'expired');
  const pass = (await scan(first.code)).data.pass;
  check('a code gives a pass', Boolean(pass));
  check('a pass needs sign-in', (await enter(pass)).status === 401);
  check('admin accounts can’t check in', (await enter(pass, 'admin')).status === 403);
  check('a pass only opens its own event', (await enter(pass, 'asha', 'other')).data.reason === 'expired');
  check('a made-up pass is refused', (await enter(`zzzzzzzzz.${'0'.repeat(32)}`, 'asha')).data.reason === 'expired' && (await enter(undefined, 'asha')).data.reason === 'expired');

  const asha = await enter(pass, 'asha');
  check('a registered member checks in', asha.status === 200 && asha.data.walkIn === false && asha.data.event.title === 'Git Workshop', asha);
  const again = await enter(pass, 'asha');
  check('checking in twice changes nothing', again.status === 200 && again.data.at === asha.data.at && (await Attendance.countDocuments({ user: ids.asha })) === 1);
  check('can’t cancel after checking in', (await call('DELETE', `/events/${ids.git}/register`, null, 'asha')).status === 409);

  const door = await Promise.all([enter(pass, 'bimal'), enter(pass, 'bimal'), enter(pass, 'bimal')]);
  check('a walk-in is registered, also when tapping fast', door.every((r) => r.status === 200) && (await Registration.countDocuments({ user: ids.bimal, status: 'registered', walkIn: true })) === 1 && (await Attendance.countDocuments({ user: ids.bimal })) === 1, door);

  await call('POST', `/events/${ids.git}/register`, {}, 'chitra');
  await call('DELETE', `/events/${ids.git}/register`, null, 'chitra');
  check('someone who cancelled may still come', (await enter(pass, 'chitra')).data.walkIn === true);

  const now = await screen();
  check('the screen counts them', now.present === 3 && now.registered === 1 && now.registeredHere + now.walkIns === now.present && now.walkIns === 2, now);

  await call('POST', `/events/${ids.git}/register`, {}, 'dev');
  await call('PATCH', `/events/admin/${ids.git}/attendance/${ids.dev}`, { status: 'absent' }, 'admin');
  check('an organiser’s mark beats a scan', (await enter(pass, 'dev')).data.reason === 'marked-absent' && (await Attendance.findOne({ user: ids.dev })).status === 'absent');
  await call('PATCH', `/events/admin/${ids.git}/attendance/${ids.dev}`, { status: 'present' }, 'admin');
  check('and can be put right', (await enter(pass, 'dev')).status === 200);

  const list = (await call('GET', `/events/admin/${ids.git}/attendance`, null, 'admin')).data.attendance;
  const row = (key) => list.find((r) => r.username === key);
  check('the list says how each came in', row('asha').via === 'qr' && !row('asha').walkIn && row('bimal').walkIn && row('dev').via === 'admin', list);

  goTo('2027-01-20T13:31:45+05:30');
  const second = await screen();
  check('the code changes', second.code !== first.code);
  goTo('2027-01-20T13:32:35+05:30');
  check('an old code stops working', (await scan(first.code)).data.reason === 'expired');
  check('but its pass still works', (await enter(pass, 'esha')).status === 200);
  goTo('2027-01-20T13:47:00+05:30');
  check('for 15 minutes', (await enter(pass, 'esha')).data.reason === 'expired');

  goTo('2027-01-20T16:20:00+05:30');
  check('open a little after the end', (await screen()).state === 'open');
  goTo('2027-01-20T16:31:00+05:30');
  check('then closed', (await screen()).state === 'closed' && (await enter(pass, 'esha')).data.reason === 'closed');
  goTo('2027-01-20T23:50:00+05:30');
  check('without an end time: open until midnight in India', (await screen('allDay')).state === 'open');
  goTo('2027-01-21T00:01:00+05:30');
  check('and closed after it', (await screen('allDay')).state === 'closed');
  await t.finish();
});
