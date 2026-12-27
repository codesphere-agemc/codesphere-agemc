// Snow builds everyone can see: igloos, snowmen and walls that members make on
// the snow of a page's boxes, in the Christmas and Winter versions.
//
// - Any signed-in member can add balls to any build. Only its builder can change
//   it otherwise, and only its builder or an admin can remove it.
// - A build melts a week after its last change.
// - Only on pages that look the same to everyone, never on private ones.
// - Admins turn it off and remove builds at /admin/site-versions.
const SiteSetting = require('../models/SiteSetting');
const SnowBuild = require('../models/SnowBuild');
const { displayName } = require('./launch');

const KEY = 'snowBuilds';
const CONFIG_MS = 10 * 1000;
const MELT_MS = 7 * 24 * 60 * 60 * 1000;
const PER_MEMBER = 3; // on one page
const PER_PAGE = 40;
const MOST_BALLS = 24;
const PACK = 0.9; // as in client/src/components/snowBuild.js

// Keep in step with SHARED in client/src/components/snowShare.js.
const PAGES = [
  /^\/$/,
  /^\/(events|team|contact|coding-club|app|open-source|leaderboard|forum|reverse-coding|aptitude|materials|projects|recruitments|results|hackathons|news)$/,
  /^\/aptitude\/(tests|leaderboard)$/,
  /^\/(aptitude\/topics|events|materials|news|results|hackathons)\/[a-z0-9-]{1,120}$/,
];

const problem = (status, message) => Object.assign(new Error(message), { status });

// ---------- on or off ----------

let config = null; // { at, enabled }

async function isEnabled() {
  if (!config || Date.now() - config.at > CONFIG_MS) {
    const doc = await SiteSetting.findOne({ key: KEY }).lean();
    config = { at: Date.now(), enabled: doc?.value?.enabled !== false }; // on until turned off
  }
  return config.enabled;
}

async function setEnabled(enabled, adminId) {
  await SiteSetting.findOneAndUpdate({ key: KEY }, { $set: { value: { enabled }, updatedBy: adminId } }, { upsert: true });
  config = { at: Date.now(), enabled };
}

const mustBeOn = async () => { if (!(await isEnabled())) throw problem(403, 'Saving snow builds is turned off.'); };

// ---------- what may be saved ----------

function cleanPage(value) {
  if (typeof value !== 'string' || !PAGES.some((page) => page.test(value))) throw problem(400, 'Builds on this page aren’t saved.');
  return value;
}

const within = (value, low, high) => Number.isFinite(value) && value >= low && value <= high;
const round = (value) => Math.round(value * 10) / 10;

function cleanBalls(value, least) {
  const fine = Array.isArray(value) && value.length >= least && value.length <= MOST_BALLS
    && value.every((b) => within(b?.x, -300, 300) && within(b?.h, 0, 175) && within(b?.r, 5, 24));
  if (!fine) throw problem(400, 'That build can’t be saved.');
  return value.map(({ x, h, r }) => ({ x: round(x), h: round(h), r: round(r) }));
}

const apart = (a, b) => Math.hypot(a.x - b.x, a.h - b.h) / ((a.r + b.r) * PACK);

// One pile that could stand: every ball is on the ground or on another one,
// none inside another, and all of them connected.
function checkPile(balls) {
  const stands = balls.every((b, i) => (Math.abs(b.h - b.r * 0.94) < 1.5 || balls.some((o) => o !== b && o.h < b.h && apart(o, b) < 1.12))
    && balls.every((o, j) => j <= i || apart(o, b) > 0.85));
  const reached = [balls[0]];
  for (const a of reached) for (const b of balls) if (!reached.includes(b) && apart(a, b) < 1.12) reached.push(b);
  if (!stands || reached.length !== balls.length) throw problem(400, 'That build can’t be saved.');
}

const cleanAt = (value) => {
  if (!within(value, 0, 1)) throw problem(400, 'That build can’t be saved.');
  return Math.round(value * 10000) / 10000;
};

const later = () => new Date(Date.now() + MELT_MS);
const standing = () => ({ meltsAt: { $gt: new Date() } }); // MongoDB takes up to a minute to delete the melted ones

// ---------- for everyone ----------

const view = (build, user) => ({
  id: String(build._id),
  box: build.box,
  at: build.at,
  rev: build.rev,
  balls: build.balls.map(({ x, h, r }) => ({ x, h, r })),
  mine: Boolean(user) && String(build.user) === String(user._id),
  ...(user ? { name: build.name } : {}), // names only for signed-in members
});

async function onPage(page, user) {
  cleanPage(page);
  if (!(await isEnabled())) return { on: false, builds: [] };
  const list = await SnowBuild.find({ page, ...standing() }).sort({ createdAt: 1 }).limit(PER_PAGE).lean();
  return { on: true, builds: list.map((build) => view(build, user)) };
}

async function create(user, body) {
  await mustBeOn();
  const page = cleanPage(body?.page);
  if (!/^[a-z0-9]{4,20}$/.test(body.box)) throw problem(400, 'That build can’t be saved.');
  const balls = cleanBalls(body.balls, 2);
  checkPile(balls);
  const at = cleanAt(body.at);
  const [mine, all] = await Promise.all([
    SnowBuild.countDocuments({ page, user: user._id, ...standing() }),
    SnowBuild.countDocuments({ page, ...standing() }),
  ]);
  const tooMany = () => problem(409, `You already have ${PER_MEMBER} builds on this page, so only you can see this one.`);
  if (mine >= PER_MEMBER) throw tooMany();
  if (all >= PER_PAGE) throw problem(409, 'This page is full of builds, so only you can see this one.');
  const build = await SnowBuild.create({
    page, box: body.box, at, balls: balls.map((b) => ({ ...b, by: user._id })), user: user._id, name: displayName(user.name), meltsAt: later(),
  });
  // Two saved at the same moment can both pass the count: the later one goes.
  const kept = await SnowBuild.find({ page, user: user._id, ...standing() }).sort({ _id: 1 }).limit(PER_MEMBER).select('_id').lean();
  if (!kept.some((b) => b._id.equals(build._id))) {
    await SnowBuild.deleteOne({ _id: build._id });
    throw tooMany();
  }
  return view(build, user);
}

const find = async (id) => {
  const build = await SnowBuild.findOne({ _id: id, ...standing() }).lean();
  if (!build) throw problem(404, 'That build has melted.');
  return build;
};

// Saves only if nobody else changed it in between.
async function change(id, make) {
  for (let i = 0; i < 4; i += 1) {
    const build = await find(id);
    const saved = await SnowBuild.findOneAndUpdate(
      { _id: id, rev: build.rev },
      { $set: { ...make(build), meltsAt: later() }, $inc: { rev: 1 } },
      { returnDocument: 'after' },
    ).lean();
    if (saved) return saved;
  }
  throw problem(409, 'Someone else is building there. Try again.');
}

/** Puts more balls on anyone's build. What is there stays as it is. */
async function add(user, id, body) {
  await mustBeOn();
  const more = cleanBalls(body?.balls, 1);
  return view(await change(id, (build) => {
    const balls = [...build.balls, ...more.map((b) => ({ ...b, by: user._id }))];
    if (balls.length > MOST_BALLS) throw problem(409, 'That build is as big as it can get.');
    checkPile(balls);
    return { balls };
  }), user);
}

/** The builder rearranges their own build. */
async function replace(user, id, body) {
  await mustBeOn();
  const balls = cleanBalls(body?.balls, 2);
  checkPile(balls);
  const at = cleanAt(body.at);
  return view(await change(id, (build) => {
    if (String(build.user) !== String(user._id)) throw problem(403, 'Only its builder can change it.');
    const same = (a) => build.balls.find((b) => Math.abs(a.x - b.x) + Math.abs(a.h - b.h) + Math.abs(a.r - b.r) < 1);
    return { at, balls: balls.map((b) => ({ ...b, by: same(b)?.by || user._id })) };
  }), user);
}

async function remove(user, id, isAdmin) {
  const build = await find(id);
  if (!isAdmin && String(build.user) !== String(user._id)) throw problem(403, 'Only its builder can remove it.');
  await SnowBuild.deleteOne({ _id: id });
  return { removed: true };
}

/** When an account is deleted. */
async function forget(userId) {
  await SnowBuild.deleteMany({ user: userId });
  await SnowBuild.updateMany({ 'balls.by': userId }, { $set: { 'balls.$[ball].by': null } }, { arrayFilters: [{ 'ball.by': userId }], timestamps: false });
}

// ---------- admin ----------

async function adminView() {
  const User = require('../models/User');
  const [enabled, list] = await Promise.all([isEnabled(), SnowBuild.find(standing()).sort({ updatedAt: -1 }).limit(500).lean()]);
  const ids = [...new Set(list.flatMap((b) => [b.user, ...b.balls.map((ball) => ball.by)]).filter(Boolean).map(String))];
  const names = new Map((await User.find({ _id: { $in: ids } }).select('name username').lean()).map((u) => [String(u._id), u.username || u.name]));
  return {
    enabled,
    builds: list.map((b) => ({
      id: String(b._id),
      page: b.page,
      name: b.name,
      username: names.get(String(b.user)) || '',
      balls: b.balls.length,
      helpers: [...new Set(b.balls.map((ball) => String(ball.by)).filter((by) => by !== String(b.user)))].map((by) => names.get(by)).filter(Boolean),
      at: b.updatedAt,
    })),
  };
}

module.exports = { isEnabled, setEnabled, onPage, create, add, replace, remove, forget, adminView, PER_MEMBER, PER_PAGE, MELT_MS };
