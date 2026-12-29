// A birthday as the member sees it, and the job that starts it.
// Usage (from server/): npm run test:birthday
process.env.OPEN_SOURCE_OFFLINE = '1';
process.env.BREVO_API_KEY = 'test-key';
process.env.BREVO_SENDER_EMAIL = 'sender@test.dev';
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, ids, load } = await start([['/api/birthday', 'routes/birthdayRoutes'], ['/api/newsletter', 'routes/newsletterRoutes']]);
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

  // Brevo is faked: nothing leaves this computer.
  const realFetch = global.fetch;
  const emails = [];
  let broken = false;
  let credits = 300;
  global.fetch = async (url, options) => {
    if (!String(url).startsWith('https://api.brevo.com')) return realFetch(url, options);
    if (String(url).endsWith('/account')) return { ok: true, json: async () => ({ plan: [{ type: 'free', credits }] }) };
    if (broken) return { ok: false, status: 500, text: async () => 'no' };
    emails.push(JSON.parse(options.body));
    return { ok: true, text: async () => '' };
  };

  // ---------- the job ----------
  check('off unless it’s the live server', job.enabled() === false && await job.tick() === null && await Birthday.countDocuments() === 0);
  process.env.BIRTHDAYS = 'on';
  const at = (time) => new Date(`${today}T${time}:00+05:30`);
  const Notification = load('models/Notification');
  await Promise.all([job.tick(at('00:05')), job.tick(at('00:05'))]);
  await job.tick(at('00:15'));
  const told = await Notification.find().lean();
  check('starts today’s birthdays, once', await Birthday.countDocuments() === 2);
  check('one notification each, by name', told.length === 2 && told.map((n) => n.title).sort().join() === 'Happy birthday, Asha!,Happy birthday, Bimal!', told);
  check('no email at night', emails.length === 0);

  // ---------- the email ----------
  await add('User', 'late', { name: '<b>Riya</b> Sen', username: 'riya', email: 'riya@x.test', role: 'user', ...born(today) });
  await call('PUT', '/newsletter/me', { birthday: false }, 'bimal');
  check('turned off in the settings', (await call('GET', '/newsletter/me', null, 'bimal')).data.birthday === false && (await call('GET', '/newsletter/me', null, 'asha')).data.birthday === true);
  await load('models/DebugProgress').collection.insertOne({ user: new (require('mongoose').Types.ObjectId)(ids.asha), completed: [{ bugId: 'x', correct: true, xp: 0, date: today, completedAt: new Date() }] });
  credits = 50; // only what's kept for sign-up codes
  await job.tick(at('07:01'));
  check('never uses the emails kept for sign-up codes', emails.length === 0);
  credits = 300;
  broken = true;
  await job.tick(at('07:11'));
  broken = false;
  await Promise.all([job.tick(at('07:21')), job.tick(at('07:21'))]);
  await job.tick(at('09:00'));
  const to = (address) => emails.filter((e) => e.to[0].email === address);
  check('one each, tried again after a failure', emails.length === 2 && to('asha@x.test').length === 1 && to('riya@x.test').length === 1 && !to('bimal@x.test').length, emails.map((e) => e.to));
  const asha = to('asha@x.test')[0];
  check('personal', asha.subject.includes('Asha') && asha.htmlContent.includes('Look how far you’ve come with us: 1 bug fixed.') && !to('riya@x.test')[0].htmlContent.includes('Look how far'), asha.textContent);
  check('names can’t add HTML', !to('riya@x.test')[0].htmlContent.includes('<b>Riya') && to('riya@x.test')[0].htmlContent.includes('&lt;b&gt;Riya'));
  const stop = new URL(asha.textContent.match(/https?:\S+unsubscribe\S+/)[0]);
  check('the stop link needs its signature', (await call('GET', `/newsletter/unsubscribe${stop.search.replace(/t=\w/, 't=z')}`)).status === 400);
  await call('GET', `/newsletter/unsubscribe${stop.search}`);
  check('and works', (await call('GET', '/newsletter/me', null, 'asha')).data.birthday === false);
  if (process.env.SAVE_EMAIL) require('fs').writeFileSync(process.env.SAVE_EMAIL, asha.htmlContent);

  // ---------- the member ----------
  const mine = async (who) => (await call('GET', '/birthday', null, who)).data.birthday;
  check('needs a sign-in', (await call('GET', '/birthday')).status === 401);
  check('today for Asha', (await mine('asha')).day === today && (await mine('asha')).extraXp === 0);
  check('not for the others', await mine('karim') === null && await mine('empty') === null && await mine('admin') === null);
  await finish(ids);
});
