// Event feedback: who may answer, for how long, what admins see, and asking.
process.env.DAILY_PRACTICE_NOTIFICATIONS = 'on';
const { run, start } = require('./helpers');

run(async () => {
  const t = await start([['/api/events', 'routes/eventDayRoutes'], ['/api/events', 'routes/eventRoutes']]);
  const { add, call, check, goTo, ids, load } = t;
  const Notification = load('models/Notification');
  const Feedback = load('models/EventFeedback');
  const { tick } = load('utils/eventFeedback');

  await add('Admin', 'admin', { name: 'Ada', email: 'ada@x.com', role: 'admin' });
  for (const key of ['asha', 'bimal', 'chitra', 'dev']) await add('User', key, { name: `${key} Das`, username: key, email: `${key}@x.com`, role: 'user' }); // eslint-disable-line no-await-in-loop
  await add('Event', 'git', { title: 'Git Workshop', slug: 'git', category: 'Workshop', description: 'x', status: 'published', date: new Date('2027-01-20T18:00:00+05:30'), endDate: new Date('2027-01-20T21:50:00+05:30') });
  await add('Event', 'old', { title: 'Old', slug: 'old', category: 'Workshop', description: 'x', status: 'published', date: new Date('2027-01-05T14:00:00+05:30'), endDate: null });
  const mark = async (who, status, event = 'git') => { await call('POST', `/events/${ids[event]}/register`, {}, who); return call('PATCH', `/events/admin/${ids[event]}/attendance/${ids[who]}`, { status }, 'admin'); };
  const send = (body, who) => call('POST', `/events/${ids.git}/feedback`, body, who);
  const good = { rating: 5, useful: '  The hands-on part ', change: '' };
  const told = (who) => Notification.countDocuments({ type: 'event-feedback', ...(who ? { user: ids[who] } : {}) });

  goTo('2027-01-20T19:00:00+05:30');
  await mark('asha', 'present');
  await mark('bimal', 'present');
  await mark('chitra', 'absent');
  await mark('dev', 'present', 'old');
  check('not while it is still on', (await send(good, 'asha')).status === 409 && (await tick()) === 0);
  goTo('2027-01-20T22:05:00+05:30');
  check('nobody is asked at night', (await tick()) === 0 && (await told()) === 0);
  check('but the form is open', (await call('GET', `/events/${ids.git}/feedback`, null, 'asha')).data.state === 'open');
  const mine = async (who) => (await call('GET', '/events/my-registrations', null, who)).data.registrations[0].feedbackOpen;
  check('My events offers it to those who came', (await mine('asha')) === true && (await mine('chitra')) === false);
  check('asks for a real rating', (await send({ rating: 0 }, 'asha')).status === 400 && (await send({ rating: 6 }, 'asha')).status === 400 && (await send({ rating: '5' }, 'asha')).status === 400 && (await send({}, 'asha')).status === 400);
  check('not too long', (await send({ rating: 4, useful: 'x'.repeat(1001) }, 'asha')).status === 400);
  check('only attendees', (await send(good, 'chitra')).status === 403 && (await send(good, 'admin')).status === 403 && (await send(good)).status === 401);
  const both = await Promise.all([send(good, 'asha'), send(good, 'asha')]);
  check('one answer each, also when tapping twice', both.some((r) => r.status === 201) && (await Feedback.countDocuments()) === 1, both);
  check('a second one is refused', (await send(good, 'asha')).status === 409 && (await mine('asha')) === false);

  goTo('2027-01-21T08:10:00+05:30');
  const asked = await Promise.all([tick(), tick()]);
  check('asked in the morning, once, only if they haven’t answered', asked[0] + asked[1] === 1 && (await told('bimal')) === 1 && (await told('asha')) === 0, asked);
  check('an event from weeks ago isn’t asked about', (await told('dev')) === 0);
  await mark('chitra', 'present');
  check('someone marked later is asked too', (await tick()) === 1 && (await told('chitra')) === 1 && (await tick()) === 0);
  await send({ rating: 2, useful: '', change: 'Start on time' }, 'bimal');

  check('members can’t read answers', (await call('GET', `/events/admin/${ids.git}/feedback`, null, 'asha')).status === 403);
  const seen = (await call('GET', `/events/admin/${ids.git}/feedback`, null, 'admin')).data;
  check('admins see the numbers', seen.count === 2 && seen.average === 3.5 && seen.attended === 3 && seen.ratings[0].count === 1 && seen.ratings[3].count === 1, seen);
  check('and the comments', seen.useful[0] === 'The hands-on part' && seen.change[0] === 'Start on time' && seen.useful.length === 1);
  check('but never who', !Object.keys(ids).some((key) => JSON.stringify(seen).includes(ids[key]) || JSON.stringify(seen).includes(key)));

  goTo('2027-01-27T21:55:00+05:30');
  check('closed after a week', (await send(good, 'chitra')).status === 409 && (await call('GET', `/events/${ids.git}/feedback`, null, 'chitra')).data.state === 'closed');
  await call('DELETE', `/events/${ids.git}`, null, 'admin');
  check('deleted with the event', (await Feedback.countDocuments()) === 0);
  await t.finish();
});
