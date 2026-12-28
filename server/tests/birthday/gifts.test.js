// The gift box, wishes, the badge, and hiding a birthday.
// Usage (from server/): npm run test:birthday
process.env.OPEN_SOURCE_OFFLINE = '1';
const { run, start } = require('../events/helpers');

run(async () => {
  const { add, call, check, finish, ids, load } = await start([
    ['/api/birthday', 'routes/birthdayRoutes'], ['/api/badges', 'routes/badgeRoutes'], ['/api/newsletter', 'routes/newsletterRoutes'], ['/api/leaderboard', 'routes/leaderboardRoutes'], ['/api/users', 'routes/userRoutes'],
  ]);
  const { dateInIndia, shiftDate } = load('utils/progress');
  const today = dateInIndia();
  const person = (key, day) => add('User', key, { name: `${key[0].toUpperCase()}${key.slice(1)} Sen`, username: key, email: `${key}@x.test`, phone: '123', role: 'user', dateOfBirth: `2005-${day.slice(5)}`, createdAt: new Date() });
  await person('asha', today);
  await person('bimal', today);
  await person('karim', shiftDate(today, 40));
  await person('riya', shiftDate(today, 41));
  await add('Admin', 'admin', { name: 'Ada', email: 'a@a.test', role: 'admin' });
  const mine = async (who) => (await call('GET', '/birthday', null, who)).data.birthday;

  // ---------- the gift box ----------
  check('closed at first', (await mine('asha')).giftXp === null);
  const opened = await Promise.all([1, 2, 3].map(() => call('POST', '/birthday/gift', null, 'asha')));
  const xp = opened[0].data.giftXp;
  check('20 to 100 XP, the same however often it’s opened', xp >= 20 && xp <= 100 && opened.every((r) => r.data.giftXp === xp), opened.map((r) => r.data));
  check('stays open', (await mine('asha')).giftXp === xp && (await mine('asha')).extraXp === 0);
  const stats = async (who) => (await call('GET', '/badges/me', null, who)).data;
  check('counts once, not three times', (await stats('asha')).stats.xp === xp, (await stats('asha')).stats.xp);
  check('not on other days', (await call('POST', '/birthday/gift', null, 'karim')).status === 404 && (await call('POST', '/birthday/gift')).status === 401);

  // ---------- the badge ----------
  const badge = async (who) => (await stats(who)).badges.find((b) => b.id === 'birthday');
  check('badge on the birthday', (await badge('asha')).earned && (await badge('asha')).how.startsWith('1 birthday '), await badge('asha'));
  check('not for the others', !(await badge('karim')).earned);
  const Birthday = load('models/Birthday');
  await Birthday.create({ user: ids.asha, day: `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`.replace('02-29', '02-28'), year: Number(today.slice(0, 4)) - 1, bonusXp: 0 });
  check('counts the birthdays', (await badge('asha')).how.startsWith('2 birthdays '));

  // ---------- whose birthday it is ----------
  const list = async (who) => (await call('GET', '/birthday/today', null, who)).data;
  const seen = await list('karim');
  check('both, by name', seen.members.map((m) => m.name).join() === 'Asha Sen,Bimal Sen', seen);
  check('nothing about their age', Object.keys(seen.members[0]).sort().join() === 'id,name,profileImage,sent,username');
  check('not yourself', (await list('asha')).members.map((m) => m.name).join() === 'Bimal Sen');
  check('members only', (await call('GET', '/birthday/today')).status === 401);

  // ---------- the day and month, never the year ----------
  await person('soon', shiftDate(today, 7));
  await person('later', shiftDate(today, 8));
  await person('next', shiftDate(today, 1));
  const coming = await list('karim');
  check('the next seven days, the nearest first', coming.coming.map((m) => m.name).join() === 'Next Sen,Soon Sen' && coming.coming[0].day === shiftDate(today, 1), coming.coming);
  const profile = async (who, by) => (await call('GET', `/users/profile/${who}`, null, by)).data.member;
  check('on the profile', (await profile('asha', 'karim')).birthday === today.slice(5));
  check('the year is nowhere', !JSON.stringify([coming, await profile('asha', 'karim')]).includes('2005') && !('dateOfBirth' in await profile('asha', 'karim')));
  await call('PUT', '/newsletter/me', { birthdayShown: false }, 'next');
  check('hidden in both places', (await list('karim')).coming.map((m) => m.name).join() === 'Soon Sen' && (await profile('next', 'karim')).birthday === '' && !('birthdayHidden' in await profile('next', 'karim')));

  // ---------- wishes ----------
  const wish = (to, who, id = 'cake') => call('POST', `/birthday/wish/${ids[to]}`, { wish: id }, who);
  const twice = await Promise.all([wish('asha', 'karim'), wish('asha', 'karim')]);
  check('one each', twice.map((r) => r.status).sort().join() === '200,409', twice);
  await wish('asha', 'riya', 'year');
  const got = (await mine('asha')).wishes;
  check('the newest first, with who sent it', got.length === 2 && got[0].from.name === 'Riya Sen' && got[1].text.includes('cake') && !JSON.stringify(got).includes('x.test'), got);
  check('the sender sees it', (await list('karim')).members[0].sent.includes('cake') && !(await list('karim')).members[1].sent);
  const Notification = load('models/Notification');
  const notes = await Notification.find({ user: ids.asha, title: /wished/ }).lean();
  check('one notification for them all', notes.length === 1 && notes[0].title === 'Riya Sen and 1 other wished you a happy birthday', notes);
  check('refused: own words, yourself, the wrong day, admins, a made-up id',
    (await wish('asha', 'bimal', '<b>hi</b>')).status === 400 && (await wish('asha', 'asha')).status === 400 && (await wish('riya', 'karim')).status === 404
    && (await wish('asha', 'admin')).status === 403 && (await call('POST', '/birthday/wish/zzz', { wish: 'cake' }, 'karim')).status === 400);

  // ---------- hiding it ----------
  const shownBadges = async () => (await call('GET', '/badges/username/asha', null, 'karim')).data.badges.map((b) => b.id);
  const row = async () => (await call('GET', '/leaderboard', null, 'karim')).data;
  check('badge on the profile', (await shownBadges()).includes('birthday'));
  check('bonus on the leaderboard', JSON.stringify(await row()).includes(`"birthdayXp":${xp}`));
  await call('PUT', '/newsletter/me', { birthdayShown: false }, 'asha');
  check('not listed, no wishes', (await list('karim')).members.map((m) => m.name).join() === 'Bimal Sen' && (await wish('asha', 'bimal')).status === 404);
  check('no badge, no bonus shown', !(await shownBadges()).includes('birthday') && !JSON.stringify(await row()).includes(`"birthdayXp":${xp}`) && !JSON.stringify(await row()).includes('"birthday"'));
  check('still theirs to enjoy', (await mine('asha')).giftXp === xp && (await badge('asha')).earned);

  // ---------- a deleted account ----------
  await load('utils/birthday').forget(ids.riya);
  check('its wishes go too', (await mine('asha')).wishes.length === 1);
  await finish();
});
