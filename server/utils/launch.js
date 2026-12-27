// New Year launch (/2027): a countdown to midnight in India, then fireworks
// that everyone watching sees together.
//
// - Off until an admin turns it on (/admin/new-year). Admins can always open it.
// - A rehearsal is a private link with its own midnight and its own room, so a
//   few people can try the whole evening without anyone else seeing it.
// - Fireworks are collected and sent to a room a few times a second, not one by
//   one, so a crowd tapping at midnight stays cheap. In memory and per process,
//   like utils/realtime.js: it suits a single server instance.
const crypto = require('crypto');
const SiteSetting = require('../models/SiteSetting');
const LaunchShow = require('../models/LaunchShow');

const KEY = 'newYearLaunch';
const MAIN = 'main';
const LAUNCH_AT = new Date('2027-01-01T00:00:00+05:30');
const ENDS_AT = new Date('2027-01-07T00:00:00+05:30'); // fireworks close after 6 January
const REHEARSAL_MS = 3 * 60 * 60 * 1000; // a rehearsal link stops working this long after its midnight

const CONFIG_TTL_MS = 10 * 1000;
const FLUSH_MS = 400;
const MAX_NAMED = 10; // named fireworks per flush; the rest are sent as a number
const COOLDOWN_MS = 2500;
const NAMES_WINDOW_MS = 15 * 60 * 1000; // names kept for the replay
const MAX_NAMES = 80;
const SAVE_MS = 15 * 1000;
const WATCHING_MS = 2000;
const HEARTBEAT_MS = 25 * 1000;
const MAX_STREAMS = 1500;
const MAX_BACKLOG = 256 * 1024; // a phone that can't keep up is dropped and reconnects

const STYLES = ['peony', 'ring', 'willow', 'code'];

// ---------- settings ----------

let cached = null; // { at, config }

function clean(value = {}) {
  const at = value.rehearsal?.at ? new Date(value.rehearsal.at) : null;
  const key = String(value.rehearsal?.key || '');
  return {
    enabled: value.enabled === true,
    fireworks: value.fireworks !== false,
    rehearsal: key && at && !Number.isNaN(at.getTime()) ? { key, at } : null,
  };
}

async function getConfig() {
  if (cached && Date.now() - cached.at < CONFIG_TTL_MS) return cached.config;
  const doc = await SiteSetting.findOne({ key: KEY }).lean();
  cached = { at: Date.now(), config: clean(doc?.value) };
  return cached.config;
}

// Returns { error } for input an admin can fix, otherwise the saved config.
async function saveConfig(body = {}, adminId = null) {
  const next = { ...(await getConfig()) };
  for (const field of ['enabled', 'fireworks']) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'boolean') return { error: `Send ${field} as true or false.` };
    next[field] = body[field];
  }
  if (body.rehearsalAt !== undefined) {
    if (body.rehearsalAt === null) {
      next.rehearsal = null;
    } else {
      const at = new Date(body.rehearsalAt);
      const wait = at.getTime() - Date.now();
      if (Number.isNaN(wait)) return { error: 'Pick a date and time for the rehearsal.' };
      if (wait < 0 || wait > 7 * 86400000) return { error: 'Pick a rehearsal time within the next 7 days.' };
      // A new link each time, so an old one can't walk into the next rehearsal.
      next.rehearsal = { key: crypto.randomBytes(9).toString('base64url'), at };
    }
  }
  await SiteSetting.findOneAndUpdate(
    { key: KEY },
    { $set: { value: next, updatedBy: adminId } },
    { upsert: true, setDefaultsOnInsert: true },
  );
  cached = { at: Date.now(), config: next };
  // Pages already open ask again, so switches work straight away.
  rooms.forEach((room) => send(room, 'config', { fireworks: next.fireworks }));
  return { config: next };
}

// The show a visitor may see: { room, at, endsAt, rehearsal }, or null.
async function openShow(rehearsalKey, { admin = false } = {}) {
  const config = await getConfig();
  if (rehearsalKey) {
    const { rehearsal } = config;
    if (!rehearsal || rehearsal.key !== String(rehearsalKey)) return null;
    const endsAt = new Date(rehearsal.at.getTime() + REHEARSAL_MS);
    if (Date.now() > endsAt.getTime()) return null;
    return { room: `rehearsal:${rehearsal.key}`, at: rehearsal.at, endsAt, rehearsal: true, fireworks: config.fireworks };
  }
  if (!config.enabled && !admin) return null;
  return { room: MAIN, at: LAUNCH_AT, endsAt: ENDS_AT, rehearsal: false, fireworks: config.fireworks };
}

// ---------- rooms ----------

const rooms = new Map(); // name -> { streams, queue, extra, launched, names, ... }
const lastLaunch = new Map(); // user id -> time

function getRoom(name) {
  if (!rooms.has(name)) {
    rooms.set(name, { name, streams: new Set(), queue: [], extra: 0, flushTimer: null, watchTimer: null, saveTimer: null, unsaved: 0, newNames: [] });
  }
  return rooms.get(name);
}

const streamCount = () => [...rooms.values()].reduce((n, room) => n + room.streams.size, 0);
const watching = (name) => rooms.get(name)?.streams.size || 0;

function send(room, event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  room.streams.forEach((res) => {
    if (res.writableLength > MAX_BACKLOG) res.destroy();
    else res.write(payload);
  });
}

// "42 watching" changes with every visitor, so it is sent at most every 2 seconds.
function announceWatching(room) {
  if (room.watchTimer) return;
  room.watchTimer = setTimeout(() => {
    room.watchTimer = null;
    send(room, 'watching', { n: room.streams.size });
    if (!room.streams.size && !room.unsaved && !room.queue.length) rooms.delete(room.name);
  }, WATCHING_MS);
  room.watchTimer.unref();
}

// Returns false when the server already has as many viewers as it can serve.
// (The page still counts down and shows its own fireworks.)
function openStream(req, res, name) {
  if (streamCount() >= MAX_STREAMS) return false;
  const room = getRoom(name);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  // Spread out, so everyone doesn't come back in the same instant after a drop.
  res.write(`retry: ${3000 + Math.floor(Math.random() * 5000)}\n\n`);
  room.streams.add(res);
  res.write(`event: watching\ndata: ${JSON.stringify({ n: room.streams.size })}\n\n`);
  announceWatching(room);
  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  res.on('error', () => {});
  res.on('close', () => {
    clearInterval(heartbeat);
    room.streams.delete(res);
    announceWatching(room);
  });
  return true;
}

// ---------- fireworks ----------

// First name only. Very short first words ("Md", "Sk", "S.") keep the next one.
function displayName(name) {
  const words = String(name || '').normalize('NFC').replace(/[^\p{L}\p{M}'. -]/gu, '').split(/\s+/).filter(Boolean);
  if (!words.length) return 'Member';
  const first = words[0].replace(/\./g, '').length <= 2 && words[1] ? `${words[0]} ${words[1]}` : words[0];
  return first.slice(0, 18);
}

function flush(room) {
  room.flushTimer = null;
  if (!room.queue.length && !room.extra) return;
  send(room, 'fireworks', { list: room.queue, more: room.extra, total: room.total });
  room.queue = [];
  room.extra = 0;
}

async function saveShow(room) {
  room.saveTimer = null;
  const { unsaved, newNames } = room;
  if (!unsaved) return;
  room.unsaved = 0;
  room.newNames = [];
  try {
    await LaunchShow.updateOne(
      { room: room.name },
      { $inc: { fireworks: unsaved }, $push: { names: { $each: newNames, $slice: MAX_NAMES } } },
      { upsert: true },
    );
  } catch (error) {
    console.error('Launch show save error:', error.message);
    room.unsaved += unsaved; // tried again with the next one
    room.newNames = [...newNames, ...room.newNames].slice(0, MAX_NAMES);
  }
}

async function savedShow(name) {
  const doc = await LaunchShow.findOne({ room: name }).lean();
  return { total: (doc?.fireworks || 0) + (rooms.get(name)?.unsaved || 0), names: doc?.names || [] };
}

/**
 * One firework from a member. show: from openShow().
 * Returns { status, message, retryMs } when refused, else { firework, total }.
 */
async function launchFirework(show, user, { id = '', style = '', x = 0.5 } = {}, now = Date.now()) {
  if (!show.fireworks) return { status: 409, message: 'Fireworks are paused for a moment.' };
  if (now < show.at.getTime()) return { status: 409, message: 'Fireworks open at midnight.' };
  if (now > show.endsAt.getTime()) return { status: 409, message: 'The New Year fireworks have ended.' };

  const userId = String(user._id);
  const wait = COOLDOWN_MS - (now - (lastLaunch.get(userId) || 0));
  if (wait > 0) return { status: 429, message: 'Reloading…', retryMs: wait };
  if (lastLaunch.size > 5000) lastLaunch.forEach((at, key) => { if (now - at > COOLDOWN_MS) lastLaunch.delete(key); });
  lastLaunch.set(userId, now);

  const room = getRoom(show.room);
  // The count continues from what was saved, also after a server restart.
  if (room.total === undefined) {
    room.loading ??= savedShow(show.room).then((saved) => { room.total ??= saved.total; }).catch(() => { room.total ??= 0; });
    await room.loading;
  }
  const spot = Number(x);
  const firework = {
    id: /^[\w-]{1,24}$/.test(String(id)) ? String(id) : crypto.randomBytes(6).toString('hex'),
    name: displayName(user.name),
    style: STYLES.includes(style) ? style : 'peony',
    x: Number.isFinite(spot) ? Math.min(0.95, Math.max(0.05, Math.round(spot * 100) / 100)) : 0.5,
  };
  room.total += 1;
  room.unsaved += 1;
  if (now - show.at.getTime() < NAMES_WINDOW_MS && room.newNames.length < MAX_NAMES && !room.newNames.includes(firework.name)) {
    room.newNames.push(firework.name);
  }
  if (room.queue.length < MAX_NAMED) room.queue.push(firework);
  else room.extra += 1;
  if (!room.flushTimer) room.flushTimer = setTimeout(() => flush(room), FLUSH_MS);
  if (!room.saveTimer) {
    room.saveTimer = setTimeout(() => saveShow(room), SAVE_MS);
    room.saveTimer.unref();
  }
  return { firework, total: room.total };
}

module.exports = {
  LAUNCH_AT, ENDS_AT, STYLES, MAIN, COOLDOWN_MS, MAX_NAMED,
  getConfig, saveConfig, openShow, openStream, watching, displayName, launchFirework, savedShow,
  saveAll: () => Promise.all([...rooms.values()].map(saveShow)),
};
