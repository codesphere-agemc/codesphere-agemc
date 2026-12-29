// The Lost Commit treasure hunt: opening times, own numbers, answers, places, XP.
// The clues here are made up for the test; the real ones are never in the code.
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && extra !== '' ? `  (${JSON.stringify(extra)})` : ''}`); };

const clue = (day, extra = {}) => ({
  day, page: `/page-${day}`, title: `Title ${day}`, riddle: `Riddle ${day}`, story: 'Story', body: 'Add {{a}} and {{a * 2}}.', hint: 'Secret hint {{a}}', after: 'Well done', vars: { a: [10, 99] }, answer: 'a * 3', ...extra,
});
const CLUES = [clue(1), clue(2), clue(3), clue(4), clue(5, { body: 'First piece {{p1|hex}}.', hint: 'Last hint', vars: {}, answer: '(p1 + p2 * 2 + p3 + p4) % 97' })];

(async () => {
  const { calculate } = require(path.join(SERVER, 'utils/huntMaths'));
  check('sums', calculate('2 + 3 * (4 - 1) % 5') === 6 && calculate('-a * 2', { a: 3 }) === -6 && calculate('xor(5, 3) + floor(7 / 2)') === 9);
  const refused = ['process.exit()', 'constructor', 'a.b', '1 +', '(1', '1 2', '1 / 0', 'toString(1)', '"x"', '__proto__'].filter((s) => { try { calculate(s, { a: 1 }); return false; } catch { return true; } });
  check('anything but sums is refused', refused.length === 10, refused);

  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const Admin = require(path.join(SERVER, 'models/Admin'));
  const User = require(path.join(SERVER, 'models/User'));
  const UserBadge = require(path.join(SERVER, 'models/UserBadge'));
  const { Hunt, HuntProgress } = require(path.join(SERVER, 'models/Hunt'));
  const hunt = require(path.join(SERVER, 'utils/hunt'));
  await Promise.all([HuntProgress.init(), Hunt.init(), UserBadge.init()]);

  const tokens = {};
  const ids = {};
  const add = async (Model, key, doc) => {
    const { insertedId } = await Model.collection.insertOne(doc);
    ids[key] = String(insertedId);
    tokens[key] = jwt.sign({ id: ids[key] }, 'test-secret');
  };
  await add(Admin, 'admin', { name: 'Ada', email: 'ada@x.com', role: 'admin' });
  for (let i = 0; i < 13; i += 1) await add(User, `m${i}`, { name: `Member${i} Das`, username: `m-${i}`, email: `m${i}@x.com`, role: 'user' }); // eslint-disable-line no-await-in-loop
  await add(User, 'staff', { name: 'Team Person', username: 'team', email: 't@x.com', role: 'user', staffRoles: ['admin'] });

  const app = express();
  app.use(express.json());
  app.use('/api/hunt', require(path.join(SERVER, 'routes/huntRoutes')));
  app.use('/api/badges', require(path.join(SERVER, 'routes/badgeRoutes')));
  app.use('/api/leaderboard', require(path.join(SERVER, 'routes/leaderboardRoutes')));
  const server = app.listen(0);
  const call = async (method, url, body, who) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${url}`, {
      method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${tokens[who]}` } : {}) }, body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  // The clock the hunt sees.
  const realNow = Date.now;
  let shift = 0;
  Date.now = () => realNow() + shift;
  const goTo = (time) => { shift = new Date(time).getTime() - realNow(); };
  const right = async (key, day) => { const h = await hunt.getHunt(); return hunt.answerFor(h, h.clues[day - 1], ids[key]); };
  goTo('2026-12-30T12:00:00+05:30');

  // ---------- admin ----------
  check('closed until an admin opens it', (await call('GET', '/hunt', null, 'm0')).data.open === false);
  check('members can’t reach the admin side', (await call('GET', '/hunt/admin', null, 'm0')).status === 403 && (await call('PUT', '/hunt/admin', { enabled: true }, 'm0')).status === 403);
  check('can’t open without clues', (await call('PUT', '/hunt/admin', { enabled: true }, 'admin')).status === 400);
  const bad = async (list, word) => { const r = await call('PUT', '/hunt/admin', { clues: list }, 'admin'); return r.status === 400 && r.data.message.includes(word); };
  check('clue file: number of clues', await bad(CLUES.slice(1), '5 clues'));
  check('clue file: missing text', await bad([clue(1, { hint: '' }), ...CLUES.slice(1)], 'Clue 1: "hint"'));
  check('clue file: unknown value', await bad([clue(1, { body: '{{zz}}' }), ...CLUES.slice(1)], 'zz'));
  check('clue file: piece used too early', await bad([CLUES[0], clue(2, { answer: 'p2 + 1' }), ...CLUES.slice(2)], 'piece'));
  check('clue file: whole answers only', await bad([clue(1, { answer: 'a / 7' }), ...CLUES.slice(1)], 'whole'));
  check('clue file: same page twice', await bad([clue(1, { page: '/page-2' }), ...CLUES.slice(1)], 'same page'));
  const saved = await call('PUT', '/hunt/admin', { clues: CLUES, enabled: true }, 'admin');
  check('clues saved and opened', saved.status === 200 && saved.data.enabled && saved.data.clues.length === 5, saved);

  // ---------- a notification every evening ----------
  const { tick } = require(path.join(SERVER, 'utils/huntReminders'));
  const Notification = require(path.join(SERVER, 'models/Notification'));
  const told = () => Notification.countDocuments({ type: 'hunt-clue' });
  const evening = (time) => { goTo(time); return tick(new Date(Date.now())); };
  delete process.env.RENDER;
  delete process.env.NODE_ENV;
  delete process.env.DAILY_PRACTICE_NOTIFICATIONS;
  await evening('2027-01-01T19:00:01+05:30');
  check('a local copy tells nobody', (await told()) === 0);
  process.env.DAILY_PRACTICE_NOTIFICATIONS = 'on';
  await User.updateOne({ _id: ids.m12 }, { $set: { mutedNotifications: ['hunt-clue'] } });
  await evening('2026-12-31T19:00:01+05:30');
  await evening('2027-01-01T18:59:58+05:30');
  await evening('2027-01-01T22:00:01+05:30');
  check('nobody is told early, or late at night', (await told()) === 0, await told());
  await call('PUT', '/hunt/admin', { enabled: false }, 'admin');
  await evening('2027-01-01T19:00:01+05:30');
  check('or while the hunt is off', (await told()) === 0);
  await call('PUT', '/hunt/admin', { enabled: true }, 'admin');
  await Promise.all([tick(new Date(Date.now())), tick(new Date(Date.now()))]);
  await evening('2027-01-01T20:30:00+05:30');
  check('7 PM: everyone once, except who turned it off', (await told()) === 13 && !(await Notification.exists({ user: ids.m12 })), await told());
  for (const day of [2, 3, 4, 5]) await evening(`2027-01-0${day}T19:00:30+05:30`); // eslint-disable-line no-await-in-loop
  await evening('2027-01-06T19:00:30+05:30');
  const letters = await Notification.find({ type: 'hunt-clue', user: ids.m0 }).sort({ _id: 1 }).lean();
  check('one an evening, for five evenings', letters.length === 5 && letters.every((n) => n.link === '/hunt') && ['first', 'clue 2', 'clue 3', 'clue 4', 'last'].every((word, i) => letters[i].title.includes(word)), letters.map((n) => n.title));
  check('they give nothing away', !/Title|Riddle|page-/.test(JSON.stringify(letters)));
  goTo('2026-12-30T12:00:00+05:30');

  // ---------- before the first evening ----------
  let view = await call('GET', '/hunt', null, 'm0');
  check('nothing about closed clues is sent', view.data.open && view.data.days.every((d) => !d.open && !d.title && !d.riddle) && !/Riddle|Secret|page-/.test(JSON.stringify(view.data)), view.data);
  check('page keeps quiet', (await call('GET', '/hunt/here?path=/page-1', null, 'm0')).data.day === null);
  check('clue can’t be opened early', (await call('POST', '/hunt/open', { day: 1, path: '/page-1' }, 'm0')).status === 404);
  check('answer can’t be sent early', (await call('POST', '/hunt/answer', { day: 1, answer: await right('m0', 1) }, 'm0')).status === 404);
  check('preview needs an admin', (await call('POST', '/hunt/open', { day: 1, path: '/page-1', preview: 1 }, 'm0')).status === 404);
  const early = await call('POST', '/hunt/open', { day: 5, preview: 1 }, 'admin');
  check('admin preview opens every clue', early.status === 200 && /First piece [0-9a-f]{2}\./.test(early.data.clue.body), early.data);
  check('admin preview checks answers and saves nothing', (await call('POST', '/hunt/answer', { day: 5, answer: await right('admin', 5), preview: 1 }, 'admin')).data.right === true && (await HuntProgress.countDocuments()) === 0);

  // ---------- day 1 ----------
  goTo('2027-01-01T18:59:58+05:30');
  check('shut two seconds before 7 PM', (await call('GET', '/hunt', null, 'm0')).data.days[0].open === false);
  goTo('2027-01-01T19:00:01+05:30');
  view = await call('GET', '/hunt', null, 'm0');
  check('clue 1 opens at 7 PM, the rest stay shut', view.data.days[0].riddle === 'Riddle 1' && !view.data.days[1].open && !JSON.stringify(view.data).includes('page-1'), view.data.days);
  check('guests can look but not play', (await call('GET', '/hunt')).data.signedIn === false && (await call('GET', '/hunt/here?path=/page-1')).status === 401);
  check('something is here', (await call('GET', '/hunt/here?path=/page-1/', null, 'm0')).data.day === 1);
  check('nothing is there', (await call('GET', '/hunt/here?path=/other', null, 'm0')).data.day === null);
  check('must be on the page to find it', (await call('POST', '/hunt/open', { day: 1, path: '/other' }, 'm0')).status === 404);
  check('must find it before answering', (await call('POST', '/hunt/answer', { day: 1, answer: await right('m0', 1) }, 'm0')).status === 409);
  const mine = await call('POST', '/hunt/open', { day: 1, path: '/page-1' }, 'm0');
  const theirs = await call('POST', '/hunt/open', { day: 1, path: '/page-1' }, 'm1');
  check('clue has numbers filled in, and no hint or answer', /^Add \d+ and \d+\.$/.test(mine.data.clue.body) && mine.data.clue.hint === null && !JSON.stringify(mine.data).includes('answer'), mine.data);
  check('each member has their own numbers', mine.data.clue.body !== theirs.data.clue.body, [mine.data.clue.body, theirs.data.clue.body]);
  check('the same member always gets the same ones', (await call('POST', '/hunt/open', { day: 1 }, 'm0')).data.clue.body === mine.data.clue.body);
  check('a friend’s answer doesn’t work', (await call('POST', '/hunt/answer', { day: 1, answer: await right('m1', 1) }, 'm0')).data.right === false);
  check('empty answer is only a reminder', (await call('POST', '/hunt/answer', { day: 1, answer: ' ' }, 'm0')).status === 400);
  await call('POST', '/hunt/answer', { day: 1, answer: 'hello' }, 'm0');
  const third = await call('POST', '/hunt/answer', { day: 1, answer: '1' }, 'm0');
  check('third wrong answer: a 30 second wait', third.data.right === false && third.data.lockedMs === 30000, third.data);
  check('even the right answer waits', (await call('POST', '/hunt/answer', { day: 1, answer: await right('m0', 1) }, 'm0')).status === 429);
  shift += 31000;
  const good = await call('POST', '/hunt/answer', { day: 1, answer: ` ${await right('m0', 1)} ` }, 'm0');
  check('right answer gives a piece', good.data.right && /^[0-9a-f]{2}$/.test(good.data.piece), good.data);
  check('solved pages go quiet', (await call('GET', '/hunt/here?path=/page-1', null, 'm0')).data.day === null);

  // ---------- the hint, and the last clue ----------
  goTo('2027-01-02T19:00:01+05:30');
  check('hint arrives with the next clue', /Secret hint \d+/.test((await call('POST', '/hunt/open', { day: 1 }, 'm1')).data.clue.hint));
  goTo('2027-01-05T19:00:01+05:30');
  const blocked = await call('POST', '/hunt/open', { day: 5, path: '/page-5' }, 'm1');
  check('last clue names the missing pieces only', blocked.data.clue.needs.join() === '1,2,3,4' && !blocked.data.clue.body, blocked.data);
  check('last answer refused without them', (await call('POST', '/hunt/answer', { day: 5, answer: await right('m1', 5) }, 'm1')).status === 409);

  const play = async (key, upTo) => {
    for (let day = 1; day <= upTo; day += 1) {
      await call('POST', '/hunt/open', { day, path: `/page-${day}` }, key); // eslint-disable-line no-await-in-loop
      const r = await call('POST', '/hunt/answer', { day, answer: await right(key, day) }, key); // eslint-disable-line no-await-in-loop
      if (!r.data.right) throw new Error(`${key} day ${day} ${JSON.stringify(r.data)}`);
      if (day === 5) return r.data;
    }
    return null;
  };
  const players = Array.from({ length: 12 }, (_, i) => `m${i}`);
  await Promise.all([...players, 'staff'].map((key) => play(key, 4)));
  const staff = await play('staff', 5);
  check('the team can finish, without a place', staff.finished && staff.place === null, staff);
  await Promise.all(players.map((key) => call('POST', '/hunt/open', { day: 5, path: '/page-5' }, key)));
  const answers = await Promise.all(players.map((key) => right(key, 5)));
  // Twelve finish in the same instant, and every one of them double taps.
  const ends = await Promise.all([...players, ...players].map((key, i) => call('POST', '/hunt/answer', { day: 5, answer: answers[i % 12] }, key)));
  const places = (await HuntProgress.find({ place: { $ne: null } }).lean()).map((p) => p.place).sort((a, b) => a - b);
  check('twelve at once, all double tapping: places 1 to 12, none skipped', places.join() === Array.from({ length: 12 }, (_, i) => i + 1).join(), places);
  check('everyone was told their place, on both taps', ends.every((e, i) => e.data.finished && e.data.place > 0 && e.data.place === ends[i % 12].data.place), ends.map((e) => e.data.place));
  const top = (await HuntProgress.find({ place: { $lte: 10 } }).lean()).map((p) => String(p.user));
  const goldFor = (await UserBadge.find({ badgeId: 'first-commit-2027-gold' }).lean()).map((b) => String(b.user));
  check('gold badge: exactly the first ten', goldFor.length === 10 && goldFor.every((id) => top.includes(id)), goldFor.length);
  check('badge for everyone who finished', (await UserBadge.countDocuments({ badgeId: 'first-commit-2027' })) === 13);
  view = await call('GET', '/hunt', null, 'm0');
  check('hunt page: place, pieces and the first ten', view.data.place > 0 && view.data.days.every((d) => d.piece) && view.data.first.length === 10 && view.data.first[0].name.startsWith('Member'), view.data);

  // ---------- certificates ----------
  const pages = await Promise.all(players.map((key) => call('GET', '/hunt', null, key)));
  const winners = pages.map((p, i) => ({ key: players[i], ...p.data })).filter((p) => p.certificate);
  check('certificate: exactly the first ten, each with its own code', winners.length === 10 && winners.every((w) => w.place <= 10) && new Set(winners.map((w) => w.certificate)).size === 10, winners.length);
  const winner = winners.find((w) => w.place === 1);
  const paper = await call('GET', `/hunt/certificate/${winner.certificate.toLowerCase()}`);
  check('anyone can check it: full name, place and commit', paper.status === 200 && paper.data.name === `Member${winner.key.slice(1)} Das` && paper.data.place === 1 && paper.data.commit === winner.days.map((d) => d.piece).join(''), paper.data);
  check('and nothing private', Object.keys(paper.data).sort().join() === 'code,commit,finishedAt,mine,name,place', Object.keys(paper.data));
  check('a made-up code finds nothing', (await call('GET', '/hunt/certificate/AAAAA-AAAAA')).status === 404 && (await call('GET', '/hunt/certificate/x')).status === 404);
  const unranked = await call('GET', '/hunt', null, 'staff');
  check('none for the team or for number 11 on', unranked.data.finishedAt && !unranked.data.certificate && pages.filter((p) => p.data.place > 10).every((p) => p.data.certificate === null));

  // ---------- medals on profiles ----------
  const medals = await Promise.all(players.map((key) => call('GET', '/badges/me', null, key)));
  check('medal on the profile: the first three only', medals.every((m, i) => (pages[i].data.place <= 3 ? m.data.medal?.place === pages[i].data.place && m.data.medal.line === pages[i].data.days.map((d) => d.piece).join('') : m.data.medal === null)), medals.map((m) => m.data.medal));
  const seenBy = await call('GET', `/badges/username/m-${winner.key.slice(1)}`, null, 'm12');
  check('other members see it too', seenBy.data.medal?.place === 1, seenBy.data.medal);
  check('none for the team', (await call('GET', '/badges/me', null, 'staff')).data.medal === null);

  // ---------- XP and badges elsewhere ----------
  const me = await call('GET', '/badges/me', null, 'm0');
  check('50 XP and the badge on the profile', me.data.stats.xp === 50 && me.data.badges.some((b) => b.id === 'first-commit-2027' && b.earned), me.data.stats?.xp);
  const other = await call('GET', '/badges/me', null, 'm12');
  check('others don’t see a badge they can’t get', !other.data.badges.some((b) => b.id.startsWith('first-commit')) && other.data.totalCount < me.data.totalCount);
  const board = await call('GET', '/leaderboard', null, 'm0');
  check('leaderboard counts it', board.data.rows.length === 12 && board.data.rows.every((r) => r.xp === 50), board.data.rows?.length);
  const weekly = await call('GET', '/leaderboard/weekly', null, 'm0');
  check('this week’s board too', weekly.data.rows.length === 12 && weekly.data.me.xp === 50, weekly.data);

  // ---------- afterwards ----------
  goTo('2027-01-11T00:00:01+05:30');
  await call('POST', '/hunt/open', { day: 1, path: '/page-1' }, 'm12');
  check('ended: no new finds, results stay', (await HuntProgress.countDocuments({ user: ids.m12 })) === 0 && (await call('GET', '/hunt/here?path=/page-1', null, 'm12')).data.day === null && (await call('GET', '/hunt', null, 'm12')).data.ended);
  const admin = await call('GET', '/hunt/admin', null, 'admin');
  check('admin sees the finishers for the medals', admin.data.finished.length === 13 && admin.data.finished.filter((f) => f.place && f.place <= 3).every((f) => f.name && f.username), admin.data.finished);
  await call('PUT', '/hunt/admin', { enabled: false }, 'admin');
  check('switched off again', (await call('GET', '/hunt', null, 'm0')).data.open === false);
  check('certificates still work when it is off', (await call('GET', `/hunt/certificate/${winner.certificate}`)).data.place === 1);
  check('admin gets the ten certificates to print', admin.data.finished.filter((f) => f.certificate).length === 10 && admin.data.finished.every((f) => Boolean(f.certificate) === Boolean(f.place && f.place <= 10)));

  Date.now = realNow;
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  console.log(fails ? `\n${fails} FAILED` : '\nAll hunt checks passed.');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
