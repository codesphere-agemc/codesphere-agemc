// The time capsule: on and off, letters nobody can read before 31 December 2027,
// wishes and their limits, admins, and giving the letters back.
const path = require('path');
const http = require('http');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
delete process.env.BREVO_API_KEY;
process.env.IMAGEKIT_PRIVATE_KEY = 'x'; // only so the account routes load
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && extra !== '' ? `  (${JSON.stringify(extra)})` : ''}`); };
const id = () => new mongoose.Types.ObjectId();
const realNow = Date.now;
const goTo = (local) => { const shift = new Date(`${local}+05:30`).getTime() - realNow(); Date.now = () => realNow() + shift; };

(async () => {
  goTo('2026-12-31T20:00:00');
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = require(path.join(SERVER, 'models/User'));
  const Notification = require(path.join(SERVER, 'models/Notification'));
  const { CapsuleLetter, Wish } = require(path.join(SERVER, 'models/Capsule'));
  await Promise.all([CapsuleLetter.init(), Wish.init()]);
  const capsule = require(path.join(SERVER, 'utils/capsule'));

  const [asha, md, late, admin] = Array.from({ length: 4 }, id);
  await User.collection.insertMany([
    { _id: asha, name: 'Asha Roy', username: 'asha', email: 'asha@x.com', role: 'user' },
    { _id: md, name: 'Md Karim', username: 'karim', email: 'md@x.com', role: 'user' },
    { _id: late, name: 'Late Sen', username: 'late', email: 'late@x.com', role: 'user' },
  ]);
  await require(path.join(SERVER, 'models/Admin')).collection.insertOne({ _id: admin, name: 'Ada', email: 'ada@x.com', role: 'admin' });

  const app = express();
  app.use(express.json());
  app.use('/api/capsule', require(path.join(SERVER, 'routes/capsuleRoutes')));
  app.use('/api/users', require(path.join(SERVER, 'routes/userRoutes')));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const token = new Map([asha, md, late, admin].map((u) => [u, jwt.sign({ id: String(u) }, 'test-secret')]));
  const call = async (method, url, who, body) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${token.get(who)}` } : {}) }, body: body && JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  const SECRET = 'Dear me, did we get the internship?\n\nLove, Asha';

  // Off
  check('off: closed for guests and members', !(await call('GET', '/capsule')).open && !(await call('GET', '/capsule', asha)).open);
  check('off: admins can look', (await call('GET', '/capsule', admin)).open);
  check('off: nobody can write', (await call('POST', '/capsule/letter', asha, { text: 'x' })).status === 404);
  check('members can’t turn it on', (await call('PUT', '/capsule/admin', asha, { enabled: true })).status === 403 && (await call('GET', '/capsule/admin', asha)).status === 403);
  await call('PUT', '/capsule/admin', admin, { enabled: true });
  check('on', (await call('GET', '/capsule/status')).enabled && (await call('GET', '/capsule/status')).writing && (await call('GET', '/capsule')).open);

  // Letters
  check('guests can’t write', (await call('POST', '/capsule/letter', null, { text: 'x' })).status === 401 && (await call('POST', '/capsule/wish', null, { text: 'x' })).status === 401);
  check('empty, too long, or not text', (await Promise.all(['  \n ', 'a'.repeat(5001), { $gt: '' }, 5].map((text) => call('POST', '/capsule/letter', asha, { text })))).every((r) => r.status === 400));
  const twice = await Promise.all([1, 2].map(() => call('POST', '/capsule/letter', asha, { text: SECRET })));
  check('a double tap seals one letter', twice.map((r) => r.status).sort().join() === '200,409' && await CapsuleLetter.countDocuments() === 1, twice);
  const everywhere = [...twice, await call('GET', '/capsule', asha), await call('GET', '/capsule', md), await call('GET', '/capsule', admin), await call('GET', '/capsule'), await call('GET', '/capsule/admin', admin)];
  check('its words come back to nobody', !JSON.stringify(everywhere).includes('internship'));
  check('the writer sees that it is sealed', everywhere[2].mine.letter.sealedAt > 0 && !('text' in everywhere[2].mine.letter) && everywhere[3].mine.letter === null);
  check('admins see only how many', everywhere[6].letters === 1);
  check('an ordinary query leaves the words out', (await CapsuleLetter.findOne()).text === undefined);
  await call('DELETE', '/capsule/letter', md);
  check('nobody can throw away another member’s letter', await CapsuleLetter.countDocuments() === 1);
  check('throw it away and write another', (await call('DELETE', '/capsule/letter', asha)).letter === null && (await call('POST', '/capsule/letter', asha, { text: SECRET })).letter !== null);
  await call('POST', '/capsule/letter', md, { text: 'Keep going.' });
  await call('POST', '/capsule/letter', late, { text: 'Bye.' });

  // Wishes
  const refuse = ['', ' ', '\u200d\u200d', 'x'.repeat(81), 'see https://a.b', 'mail me a@b.com', 'call 98765 43210', 'join codes.com', { a: 1 }];
  check('wishes that are refused', (await Promise.all(refuse.map((text) => call('POST', '/capsule/wish', md, { text })))).every((r) => r.status === 400));
  const sent = await call('POST', '/capsule/wish', md, { text: '  Placement by 31-12-2027!\n\u202e  ক্ষ  ' });
  check('a wish is tidied, with a first name', sent.wish?.text === 'Placement by 31-12-2027! ক্ষ' && sent.wish.name === 'Md Karim', sent);
  check('one wish each', (await call('POST', '/capsule/wish', md, { text: 'Another' })).status === 409);
  await call('POST', '/capsule/wish', asha, { text: 'Ship my first app' });
  const wall = await call('GET', '/capsule');
  check('guests see the wishes, newest first', wall.total === 2 && wall.wishes[0].text === 'Ship my first app' && wall.mine === null, wall);
  check('no usernames or ids of people on the wall', !/karim@|"username"|"user"/.test(JSON.stringify(wall)));
  check('members can’t take one down', (await call('PUT', `/capsule/admin/wishes/${sent.wish.id}`, asha, { removed: true })).status === 403);
  await call('PUT', `/capsule/admin/wishes/${sent.wish.id}`, admin, { removed: true });
  const down = await call('GET', '/capsule', md);
  check('taken down at once, and its writer is told', down.total === 1 && down.mine.wish.removed === true, down);
  await call('DELETE', '/capsule/wish', md);
  check('it can’t be sent again', (await call('POST', '/capsule/wish', md, { text: 'Again' })).status === 409);
  await call('PUT', `/capsule/admin/wishes/${sent.wish.id}`, admin, { removed: false });
  check('an admin can put it back', (await call('GET', '/capsule')).total === 2);
  check('unknown wish', (await call('PUT', '/capsule/admin/wishes/nope', admin, { removed: true })).status === 404 && (await call('PUT', `/capsule/admin/wishes/${id()}`, admin, { removed: true })).status === 404);
  check('take my own back', (await call('DELETE', '/capsule/wish', asha)).wish === null && (await call('GET', '/capsule')).total === 1);

  // Deleting an account
  await call('DELETE', '/users/profile', late);
  check('a deleted account takes its letter with it', await User.countDocuments({ _id: late }) === 0 && await CapsuleLetter.countDocuments({ user: late }) === 0);

  // After 6 January
  goTo('2027-01-06T23:58:00');
  check('6 January: still open', (await call('GET', '/capsule/status')).writing);
  goTo('2027-01-07T00:01:00');
  check('7 January: writing is closed', (await call('POST', '/capsule/wish', asha, { text: 'Late' })).status === 403 && (await call('GET', '/capsule')).writing === false);
  await call('PUT', '/capsule/admin', admin, { enabled: false });
  const off = await call('GET', '/capsule', asha);
  check('turned off: writers still find their letter, without the wishes', off.open && off.mine.letter && off.wishes.length === 0 && !(await call('GET', '/capsule')).open);

  // 31 December 2027
  goTo('2027-12-30T23:58:00');
  check('one minute early: still locked', !JSON.stringify(await call('GET', '/capsule', asha)).includes('internship'));
  check('nobody is told early', (await capsule.giveBack(new Date(Date.now()))).told === 0);
  goTo('2027-12-31T00:01:00');
  const back = await call('GET', '/capsule', asha);
  check('open: the writer gets every word back', back.mine.letter?.text === SECRET, back.mine);
  check('nobody else does', !JSON.stringify([await call('GET', '/capsule', md), await call('GET', '/capsule', admin), await call('GET', '/capsule/admin', admin), await call('GET', '/capsule')]).includes('internship'));
  check('not told at midnight', (await capsule.giveBack(new Date(Date.now()))).told === 0);

  goTo('2027-12-31T08:30:00');
  const runs = await Promise.all([1, 2].map(() => capsule.giveBack(new Date(Date.now()))));
  check('told once each, even by two servers', runs[0].told + runs[1].told === 2 && await Notification.countDocuments({ type: 'time-capsule' }) === 2, runs);

  // Email: a stand-in for Brevo. Karim's letter is the only one not marked as read here.
  const mails = [];
  let broken = true;
  const brevo = http.createServer((q, s) => {
    let body = '';
    q.on('data', (d) => { body += d; }).on('end', () => {
      if (q.url.endsWith('/account')) return s.end(JSON.stringify({ plan: [{ type: 'free', credits: 200 }] }));
      if (broken) { s.statusCode = 500; return s.end('no'); }
      mails.push(JSON.parse(body));
      return s.end('{}');
    });
  }).listen(0);
  process.env.BREVO_API_KEY = 'k';
  process.env.BREVO_API_URL = `http://127.0.0.1:${brevo.address().port}/smtp/email`;
  await CapsuleLetter.updateOne({ user: md }, { $set: { openedAt: null } });
  const failed = await capsule.giveBack(new Date(Date.now()));
  broken = false;
  const sentNow = await capsule.giveBack(new Date(Date.now()));
  const again = await capsule.giveBack(new Date(Date.now()));
  check('email: tried again after a failure, then sent once', failed.emailed === 0 && sentNow.emailed === 1 && again.emailed === 0 && mails.length === 1, { failed, sentNow, again });
  check('email: only to a member who hasn’t read it, with a link and not the letter', mails[0]?.to[0].email === 'md@x.com' && mails[0].htmlContent.includes('/capsule') && !mails[0].htmlContent.includes('Keep going'));

  console.log(fails ? `\n${fails} FAILED` : '\nAll time capsule checks passed.');
  brevo.close();
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
