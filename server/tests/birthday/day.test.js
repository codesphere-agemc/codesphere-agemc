// A birthday as the member sees it, and the job that starts it.
// Usage (from server/): npm run test:birthday
process.env.OPEN_SOURCE_OFFLINE = '1';
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, ids, load } = await start([['/api/birthday', 'routes/birthdayRoutes']]);
  const { dateInIndia, shiftDate } = load('utils/progress');
  const Birthday = load('models/Birthday');
  const job = load('utils/birthdayJob');
  const today = dateInIndia();
  const person = (key, extra) => add('User', key, { name: `${key[0].toUpperCase()}${key.slice(1)} Sen`, username: key, email: `${key}@x.test`, role: 'user', ...extra });
  const born = (day) => ({ dateOfBirth: `2005-${day.slice(5)}` });
  await person('asha', born(today));
  await person('bimal', born(today));
  await person('karim', born(shiftDate(today, 1)));
  await person('empty', {});
  await add('Admin', 'admin', { name: 'Ada', email: 'a@a.test', role: 'admin' });

  // ---------- the job ----------
  check('off unless it’s the live server', job.enabled() === false && await job.tick() === null && await Birthday.countDocuments() === 0);
  process.env.BIRTHDAYS = 'on';
  await Promise.all([job.tick(), job.tick()]);
  await job.tick();
  check('starts today’s birthdays, once', await Birthday.countDocuments() === 2);

  // ---------- the member ----------
  const mine = async (who) => (await call('GET', '/birthday', null, who)).data.birthday;
  check('needs a sign-in', (await call('GET', '/birthday')).status === 401);
  check('today for Asha', (await mine('asha')).day === today && (await mine('asha')).extraXp === 0);
  check('not for the others', await mine('karim') === null && await mine('empty') === null && await mine('admin') === null);
  await finish(ids);
});
