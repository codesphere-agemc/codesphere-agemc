// Half-year race and GitHub XP: season dates in India time, XP counted only
// inside a season, 60 XP per merged pull request, winners frozen once with
// their badges, and race emails (preference, admin announcement, winners
// email) with Brevo faked. Usage (from server/): npm run test:leaderboard
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
process.env.OPEN_SOURCE_OFFLINE = '1';
process.env.BREVO_API_KEY = 'test-key';
process.env.BREVO_SENDER_EMAIL = 'sender@test.dev';
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');
const jwt = req('jsonwebtoken');

let fails = 0;
const check = (label, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra !== '' ? `  (${extra})` : ''}`); };
const ist = (local) => new Date(`${local}+05:30`);

(async () => {
  // Season dates (pure).
  const seasons = require(path.join(SERVER, 'utils/seasons'));
  check('30 Jun 23:59 IST is in H1', seasons.seasonIdAt(ist('2027-06-30T23:59:59')) === '2027-H1');
  check('1 Jul 00:00 IST is in H2', seasons.seasonIdAt(ist('2027-07-01T00:00:00')) === '2027-H2');
  check('31 Dec 23:59 IST is in H2', seasons.seasonIdAt(ist('2027-12-31T23:59:59')) === '2027-H2');
  const h1 = seasons.seasonRange('2027-H1');
  check('H1 runs 1 Jan to 1 Jul IST', h1.start.getTime() === ist('2027-01-01T00:00:00').getTime() && h1.end.getTime() === ist('2027-07-01T00:00:00').getTime(), h1.label);
  check('H2 ends at the next new year', seasons.seasonRange('2027-H2').end.getTime() === ist('2028-01-01T00:00:00').getTime());
  const before = seasons.currentSeason(ist('2026-12-24T12:00:00'));
  check('before 2027 the first race is shown as upcoming', before.id === '2027-H1' && before.status === 'upcoming' && before.daysToStart === 8, JSON.stringify(before));
  const live = seasons.currentSeason(ist('2027-06-30T12:00:00'));
  check('on 30 Jun H1 is live with 1 day left', live.id === '2027-H1' && live.status === 'live' && live.daysLeft === 1, JSON.stringify(live));
  check('no finished races before 1 Jul 2027', seasons.finishedSeasonIds(ist('2027-06-30T23:00:00')).length === 0);
  check('H1 2027 is finished on 1 Jul', seasons.finishedSeasonIds(ist('2027-07-01T00:00:01')).join() === '2027-H1');

  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const User = require(path.join(SERVER, 'models/User'));
  const DebugProgress = require(path.join(SERVER, 'models/DebugProgress'));
  const UserBadge = require(path.join(SERVER, 'models/UserBadge'));
  const SeasonResult = require(path.join(SERVER, 'models/SeasonResult'));
  const { setGithubDataForTests } = require(path.join(SERVER, 'utils/openSource'));

  const mk = (name, extra = {}) => User.collection.insertOne({ name, email: `${name.toLowerCase()}@x.com`, role: 'user', ...extra });
  const asha = (await mk('Asha', { githubConnection: { login: 'Asha-GH' } })).insertedId;
  const ravi = (await mk('Ravi', { github: 'https://github.com/ravi-dev/' })).insertedId;
  const meera = (await mk('Meera')).insertedId;
  const dev = (await mk('Dev')).insertedId;

  const fix = (local, xp) => ({ bugId: 'py-undefined', picked: 0, correct: true, xp, date: local.slice(0, 10), completedAt: ist(local) });
  await DebugProgress.create([
    // Ravi: 30 XP on the last minute of H1, 500 XP on the first minute of H2.
    { user: ravi, completed: [fix('2027-06-30T23:59:00', 30), fix('2027-07-01T00:00:00', 500)] },
    { user: meera, completed: [fix('2027-03-10T10:00:00', 50)] },
    { user: dev, completed: [fix('2027-02-01T10:00:00', 20)] },
  ]);

  setGithubDataForTests({
    pulls: [
      { user: { login: 'asha-gh', type: 'User' }, merged_at: '2027-02-01T10:00:00Z', state: 'closed' },
      { user: { login: 'Asha-GH', type: 'User' }, merged_at: '2027-05-01T10:00:00Z', state: 'closed' },
      { user: { login: 'asha-gh', type: 'User' }, merged_at: null, state: 'open' },
      { user: { login: 'asha-gh', type: 'User' }, merged_at: '2027-08-01T10:00:00Z', state: 'closed' },
      { user: { login: 'dependabot', type: 'Bot' }, merged_at: '2027-02-01T10:00:00Z', state: 'closed' },
      { user: { login: 'stranger', type: 'User' }, merged_at: '2027-02-01T10:00:00Z', state: 'closed' },
    ],
  });

  // Fake Brevo: record every send instead of calling the API. Must be in place
  // before the routes load utils/broadcast.js.
  const sentEmails = [];
  const mailer = require(path.join(SERVER, 'utils/mailer'));
  mailer.sendEmail = async (payload) => { sentEmails.push(payload); };
  mailer.sendBulk = async (meta, send) => send();
  const recipientsOf = (payload) => (payload?.messageVersions || []).map((v) => v.to[0].email).sort().join();

  const router = require(path.join(SERVER, 'routes/leaderboardRoutes'));
  const { rankedPeriod, freezeSeason, winnersEmail } = router.testHooks;

  const rows = await rankedPeriod(h1.start, h1.end);
  const by = (id) => rows.find((r) => r.id === String(id));
  check('merged PRs give 60 XP each, only merged and in the window', by(asha)?.xp === 120 && by(asha)?.githubXp === 120, JSON.stringify(by(asha)));
  check('XP at 30 Jun 23:59 counts, 1 Jul 00:00 does not', by(ravi)?.xp === 30, JSON.stringify(by(ravi)));
  check('ranked by XP', rows.map((r) => r.id).join() === [asha, meera, ravi, dev].map(String).join(), rows.map((r) => `${r.name}:${r.xp}`).join(' '));
  check('ranks 1..4', rows.map((r) => r.rank).join() === '1,2,3,4');

  const app = express();
  app.use(express.json());
  app.use('/api/leaderboard', router);
  app.use('/api/newsletter', require(path.join(SERVER, 'routes/newsletterRoutes')));
  const server = app.listen(0);
  const get = async (url) => (await fetch(`http://localhost:${server.address().port}/api${url}`)).json();
  const tok = (id) => jwt.sign({ id: String(id) }, 'test-secret');
  const call = async (method, url, id, body) => {
    const res = await fetch(`http://localhost:${server.address().port}/api${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(id ? { Authorization: `Bearer ${tok(id)}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* HTML page */ }
    return { status: res.status, json, text };
  };

  const all = await get('/leaderboard?sort=xp');
  const ashaAll = all.rows.find((r) => r.username === '' && r.githubXp);
  check('all-time XP includes every merged PR (3 x 60)', ashaAll?.githubXp === 180 && ashaAll?.xp === 180, JSON.stringify(ashaAll && { xp: ashaAll.xp, gh: ashaAll.githubXp }));

  const os = await get('/leaderboard/opensource');
  check('open-source board ranks by XP', os.xpPerMergedPR === 60 && os.rows[0]?.xp === 180 && os.rows[0]?.mergedPRs === 3, JSON.stringify(os.rows[0]));
  check('bots are left out', !os.rows.some((r) => r.github === 'dependabot'));

  const season = await get('/leaderboard/season');
  check('season endpoint returns the race and rewards', season.season?.id && season.rewards?.places?.length === 3 && season.xpPerMergedPR === 60, JSON.stringify(season.season));

  // The CodeSphere team is not ranked anywhere, but keeps its XP.
  const CoreMember = require(path.join(SERVER, 'models/CoreMember'));
  await CoreMember.create([
    { name: 'Prof. Tara  Sen', role: 'Faculty Coordinator' },
    { name: 'Someone Else', role: 'Student Member', githubLink: 'https://github.com/team-gh/' },
    { name: 'Nobody Here', role: 'Student Member' },
  ]);
  const teamIds = [
    (await mk('tara sen')).insertedId,
    (await User.collection.insertOne({ name: 'Renamed', email: 'renamed@x.com', role: 'user', githubConnection: { login: 'Team-GH' } })).insertedId,
    (await mk('Lead', { staffRoles: ['admin'] })).insertedId,
  ];
  const mod = (await mk('Mod', { staffRoles: ['moderator'] })).insertedId;
  await DebugProgress.create([...teamIds, mod].map((user) => ({ user, completed: [fix('2027-02-01T10:00:00', 900)] })));
  const { teamMemberIds } = require(path.join(SERVER, 'utils/teamMembers'));
  check('team: Team page by name or GitHub, and staff admins only', [...await teamMemberIds()].sort().join() === teamIds.map(String).sort().join());
  const raceIds = (await rankedPeriod(h1.start, h1.end)).map((r) => r.id);
  check('the race leaves out the team, not other students', !teamIds.some((id) => raceIds.includes(String(id))) && raceIds.includes(String(mod)) && raceIds.length === 5, raceIds.length);
  const asTeam = (await call('GET', '/leaderboard', teamIds[0])).json;
  check('so does the main board, and it says why', asTeam.onTeam === true && asTeam.me === null && asTeam.totalPlayers === 5 && !asTeam.rows.some((r) => ['tara sen', 'Renamed', 'Lead'].includes(r.name)), asTeam.totalPlayers);
  check('students are told nothing about it', (await call('GET', '/leaderboard', asha)).json.onTeam === false);
  const { badgeLeaderboard } = require(path.join(SERVER, 'utils/badges'));
  const badgeBoard = await badgeLeaderboard(teamIds[2], 50);
  check('and the badge board', badgeBoard.currentUser === null && !badgeBoard.leaderboard.some((r) => teamIds.map(String).includes(r.id)));
  // Prokash Ghosh is on the Team page, but stays ranked with the same XP.
  await CoreMember.create({ name: 'Prokash Ghosh', role: 'Student Member', githubLink: 'https://github.com/prokash-gh' });
  const prokash = (await User.collection.insertOne({ name: 'Prokash G', email: 'prokash@x.com', role: 'user', staffRoles: ['admin'], githubConnection: { login: 'prokash-gh' } })).insertedId;
  await DebugProgress.create({ user: prokash, completed: [fix('2027-02-01T10:00:00', 700)] });
  // 700 XP in one day counts as 281 (the daily limit).
  check('exception: ranked in the race with the same XP', (await rankedPeriod(h1.start, h1.end)).find((r) => r.id === String(prokash))?.xp === 281);
  const asProkash = (await call('GET', '/leaderboard', prokash)).json;
  check('and on the main board, while the rest of the team is not', asProkash.onTeam === false && asProkash.me !== null && asProkash.totalPlayers === 6);
  await DebugProgress.deleteMany({ user: prokash });
  await User.deleteOne({ _id: prokash });

  await DebugProgress.deleteMany({ user: { $in: [...teamIds, mod] } });
  await User.deleteMany({ _id: { $in: [...teamIds, mod] } });

  // Race email preference: on by default, off from the profile or the email link.
  const prefs = await call('GET', '/newsletter/me', asha);
  check('race emails are on by default', prefs.json?.race === true, JSON.stringify(prefs.json));
  const off = await call('PUT', '/newsletter/me', meera, { race: false });
  check('a member can turn race emails off', off.json?.race === false && off.json?.updates === true, JSON.stringify(off.json));
  const { unsubscribeToken } = require(path.join(SERVER, 'utils/newsletter'));
  const unsub = await call('GET', `/newsletter/unsubscribe?u=${dev}&t=${unsubscribeToken(String(dev))}&list=race`);
  const devAfter = await User.findById(dev).lean();
  check('the race unsubscribe link turns off only race emails', unsub.status === 200 && devAfter.raceEmailsOptOut === true && !devAfter.updateEmailsOptOut, unsub.status);

  // Admin "Send race update".
  const boss = (await mk('Boss', { role: 'admin' })).insertedId;
  const helper = (await mk('Helper', { staffRoles: ['admin'] })).insertedId;
  const denied = await call('GET', '/leaderboard/season/announce', asha);
  check('members cannot open the race update tools', denied.status === 403, denied.status);
  const info = await call('GET', '/leaderboard/season/announce', boss);
  // Asha, Ravi and Helper (a member with the Admin staff role) still have race emails on.
  check('audience counts only members with race emails on', info.json?.audience === 3 && info.json?.draft?.subject && info.json?.lastSent === null, JSON.stringify(info.json && { a: info.json.audience, d: info.json.draft?.subject }));
  const preview = await call('POST', '/leaderboard/season/announce/preview', boss, { subject: 'Race test', message: 'Hello racers' });
  check('preview shows the email with the race card', preview.status === 200 && /Hello racers/.test(preview.json?.html) && /View the race/.test(preview.json?.html) && /certificate/.test(preview.json?.html));
  check('preview sends nothing', sentEmails.length === 0);
  const sent = await call('POST', '/leaderboard/season/announce', helper, { subject: 'Race test', message: 'Hello racers', sendNotification: true });
  check('a staff admin can send the race update', sent.status === 200 && sent.json?.sent === 3, JSON.stringify(sent.json));
  check('race update goes only to members with race emails on', recipientsOf(sentEmails[0]) === 'asha@x.com,helper@x.com,ravi@x.com', recipientsOf(sentEmails[0]));
  check('each race email has a race unsubscribe link', (sentEmails[0]?.messageVersions || []).every((v) => /list=race/.test(v.htmlContent)));
  const Notification = require(path.join(SERVER, 'models/Notification'));
  check('in-app notification reaches every member', (await Notification.countDocuments({ link: '/leaderboard#race' })) === 5);
  const again = await call('POST', '/leaderboard/season/announce', boss, { subject: 'Again' });
  check('a second send within 10 minutes is blocked', again.status === 429 && sentEmails.length === 1, again.status);
  const after = await call('GET', '/leaderboard/season/announce', boss);
  check('the card shows who sent it last', after.json?.lastSent?.by === 'Helper' && after.json?.cooldownMs > 0);

  sentEmails.length = 0;
  await freezeSeason('2027-H1');
  await freezeSeason('2027-H1'); // second call must change nothing
  await winnersEmail();
  const { sendWinnersEmail } = require(path.join(SERVER, 'utils/raceEmails'));
  const repeat = await sendWinnersEmail('2027-H1');
  check('winners email sent once', sentEmails.length === 1 && repeat.skipped === true, sentEmails.length);
  check('winners email names the top 3 and skips opted-out members', /winners/.test(sentEmails[0]?.subject) && /Asha/.test(sentEmails[0]?.htmlContent) && /Meera/.test(sentEmails[0]?.htmlContent) && recipientsOf(sentEmails[0]) === 'asha@x.com,helper@x.com,ravi@x.com', recipientsOf(sentEmails[0]));
  const results = await SeasonResult.find({ season: '2027-H1' }).lean();
  check('season frozen once', results.length === 1);
  check('top 3 saved', results[0]?.winners.map((w) => `${w.rank}:${w.name}`).join() === '1:Asha,2:Meera,3:Ravi', JSON.stringify(results[0]?.winners));
  const badges = await UserBadge.find({ badgeId: /^season-/ }).lean();
  const badgeOf = (id) => badges.filter((b) => String(b.user) === String(id)).map((b) => b.badgeId).join();
  check('winners get their badge once', badges.length === 3 && badgeOf(asha) === 'season-champion' && badgeOf(meera) === 'season-runner-up' && badgeOf(ravi) === 'season-third', badges.map((b) => b.badgeId).join());
  check('4th place gets no badge', badgeOf(dev) === '');
  check('badge note names the season', /Jan–Jun 2027: #1 with 120 XP/.test(badges.find((b) => b.badgeId === 'season-champion')?.note || ''));

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
