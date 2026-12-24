// Half-year race and GitHub XP: season dates in India time, XP counted only
// inside a season, 60 XP per merged pull request, and winners frozen once
// with their badges. Usage (from server/): npm run test:leaderboard
const path = require('path');
const SERVER = path.resolve(__dirname, '../..');
process.env.JWT_SECRET = 'test-secret';
process.env.OPEN_SOURCE_OFFLINE = '1';
const { MongoMemoryServer } = require('mongodb-memory-server');
const req = (m) => require(path.join(SERVER, 'node_modules', m));
const mongoose = req('mongoose');
const express = req('express');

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

  const router = require(path.join(SERVER, 'routes/leaderboardRoutes'));
  const { rankedPeriod, freezeSeason } = router.testHooks;

  const rows = await rankedPeriod(h1.start, h1.end);
  const by = (id) => rows.find((r) => r.id === String(id));
  check('merged PRs give 60 XP each, only merged and in the window', by(asha)?.xp === 120 && by(asha)?.githubXp === 120, JSON.stringify(by(asha)));
  check('XP at 30 Jun 23:59 counts, 1 Jul 00:00 does not', by(ravi)?.xp === 30, JSON.stringify(by(ravi)));
  check('ranked by XP', rows.map((r) => r.id).join() === [asha, meera, ravi, dev].map(String).join(), rows.map((r) => `${r.name}:${r.xp}`).join(' '));
  check('ranks 1..4', rows.map((r) => r.rank).join() === '1,2,3,4');

  const app = express();
  app.use(express.json());
  app.use('/api/leaderboard', router);
  const server = app.listen(0);
  const get = async (url) => (await fetch(`http://localhost:${server.address().port}/api${url}`)).json();

  const all = await get('/leaderboard?sort=xp');
  const ashaAll = all.rows.find((r) => r.username === '' && r.githubXp);
  check('all-time XP includes every merged PR (3 x 60)', ashaAll?.githubXp === 180 && ashaAll?.xp === 180, JSON.stringify(ashaAll && { xp: ashaAll.xp, gh: ashaAll.githubXp }));

  const os = await get('/leaderboard/opensource');
  check('open-source board ranks by XP', os.xpPerMergedPR === 60 && os.rows[0]?.xp === 180 && os.rows[0]?.mergedPRs === 3, JSON.stringify(os.rows[0]));
  check('bots are left out', !os.rows.some((r) => r.github === 'dependabot'));

  const season = await get('/leaderboard/season');
  check('season endpoint returns the race and rewards', season.season?.id && season.rewards?.places?.length === 3 && season.xpPerMergedPR === 60, JSON.stringify(season.season));

  await freezeSeason('2027-H1');
  await freezeSeason('2027-H1'); // second call must change nothing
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
