// Department and date of birth: required for new members, asked of old ones,
// and a date of birth that can be corrected once.
// Usage (from server/): npm run test:birthday
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, goTo, ids, load } = await start([['/api/auth', 'routes/authRoutes'], ['/api/users', 'routes/userRoutes']]);
  const { isBirthDate } = load('utils/memberDetails');
  const User = load('models/User');
  const EmailOtp = load('models/EmailOtp');
  goTo('2027-03-10T06:00:00Z');

  // ---------- dates ----------
  check('15 today is old enough, tomorrow isn’t', isBirthDate('2012-03-10') && !isBirthDate('2012-03-11'));
  check('80 is the oldest', isBirthDate('1946-03-11') && !isBirthDate('1946-03-10'));
  check('only real dates', isBirthDate('2004-02-29') && ['2005-02-29', '2005-13-01', '2005-1-1', '10/03/2005', '', null, 5, {}].every((d) => !isBirthDate(d)));

  // ---------- signing up ----------
  const signUp = async (email, extra) => {
    await EmailOtp.collection.insertOne({ email, verifiedAt: new Date(), expiresAt: new Date(Date.now() + 1e6) });
    return call('POST', '/auth/register', { name: 'Mita Das', email, password: 'longenough', collegeName: 'AGEMC', yearOfStudy: '1st Year', graduationYear: '2030', ...extra });
  };
  check('sign-up needs a department', (await signUp('a@x.test', { dateOfBirth: '2007-03-10' })).status === 400);
  check('and a date of birth', (await signUp('b@x.test', { department: 'Electrical Engineering' })).status === 400);
  check('from the list only', (await signUp('c@x.test', { department: 'Other', dateOfBirth: '2007-03-10' })).status === 400);
  let r = await signUp('d@x.test', { department: 'Electrical Engineering', dateOfBirth: '2007-03-10' });
  const mita = await User.findOne({ email: 'd@x.test' }).lean();
  check('both are saved', r.status === 201 && mita.department === 'Electrical Engineering' && mita.dateOfBirth === '2007-03-10' && mita.birthDateFixed === false, r);
  r = await call('POST', '/auth/login', { email: 'd@x.test', password: 'longenough' });
  check('new members aren’t asked again', r.data.user.needsDetails === false, r);

  // ---------- members from before ----------
  await add('User', 'old', { name: 'Old One', username: 'old', email: 'old@x.test', role: 'user', collegeName: 'AGEMC', yearOfStudy: '2nd Year' });
  await add('User', 'mech', { name: 'Mech One', username: 'mech', email: 'mech@x.test', role: 'user', department: 'Mechanical Engineering', dateOfBirth: '2004-05-05', collegeName: 'AGEMC', yearOfStudy: '2nd Year' });
  await add('User', 'slash', { name: 'Slash', username: 'slash', email: 's@x.test', role: 'user', department: 'Electrical Engineering', dateOfBirth: '05/05/2004', collegeName: 'AGEMC', yearOfStudy: '2nd Year' });
  await add('Admin', 'admin', { name: 'Ada', email: 'a@a.test', role: 'admin' });
  const asked = async (who) => (await call('GET', '/auth/me', null, who)).data.user.needsDetails;
  check('someone with neither is asked', await asked('old') === true);
  check('an old department with a date isn’t', await asked('mech') === false);
  check('an unreadable date is asked for again', await asked('slash') === true);
  check('admins aren’t', await asked('admin') === false);

  const save = (who, body) => call('PATCH', '/users/profile', body, who);
  check('refuses Mechanical now', (await save('old', { department: 'Mechanical Engineering', dateOfBirth: '2005-01-02' })).status === 400);
  check('a department alone doesn’t finish it', (await save('old', { department: 'Electrical Engineering', dateOfBirth: '' })).data.needsDetails === true);
  r = await save('old', { department: 'Artificial Intelligence', dateOfBirth: '2005-01-02' });
  check('saving both ends it', r.data.needsDetails === false && r.data.user.birthDateFixed === false, r);
  check('the profile form can send them back unchanged', (await save('mech', { department: 'Mechanical Engineering', dateOfBirth: '2004-05-05', city: 'Alipurduar' })).status === 200 && (await User.findById(ids.mech).lean()).birthDateFixed !== true);
  check('but can’t empty them', (await save('mech', { dateOfBirth: '' })).status === 400 && (await save('mech', { department: '' })).status === 400);

  // ---------- one correction ----------
  check('one correction', (await save('old', { dateOfBirth: '2005-02-01' })).status === 200);
  check('not two', (await save('old', { dateOfBirth: '2005-02-02' })).status === 403);
  check('nor by setting the flag', (await save('old', { birthDateFixed: false })).status === 400);
  check('the rest of the profile still saves', (await save('old', { dateOfBirth: '2005-02-01', city: 'Falakata' })).status === 200);
  const byAdmin = (who, dateOfBirth) => call('PUT', `/users/admin/${ids.old}/date-of-birth`, { dateOfBirth }, who);
  check('members can’t use the admin’s way', (await byAdmin('mech', '2005-02-02')).status === 403);
  check('an admin can', (await byAdmin('admin', '2005-02-03')).data.dateOfBirth === '2005-02-03' && (await byAdmin('admin', 'x')).status === 400);

  // ---------- privacy ----------
  r = await call('GET', '/users/profile/old', null, 'mech');
  check('other members never see it', r.status === 200 && !JSON.stringify(r.data).includes('2005') && !('birthDateFixed' in r.data.member), r);
  await finish();
});
