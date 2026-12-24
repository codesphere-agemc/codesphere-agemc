// Measures the site as it runs: how fast requests are answered, how busy the
// server is, and who is using the site.
//
// Everything is kept in memory and saved every 30 seconds in one small batch,
// so tracking never slows a request down. Visits are only recorded on the live
// server (Render or NODE_ENV=production), because a local copy may share the
// live database. INSIGHTS_TRACK=on|off overrides that.

const crypto = require('crypto');
const { performance, monitorEventLoopDelay } = require('perf_hooks');
const { DailyActivity, DailyVisitor, DailyStat } = require('../models/Insight');
const { dateInIndia } = require('./progress');

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const FLUSH_MS = 30 * 1000;
const ONLINE_MS = 5 * 60 * 1000;
const KEEP_DAYS = 90;
const MAX_SAMPLES = 20000;
const MAX_PEOPLE = 20000;

const SECTIONS = new Set(['events', 'hackathons', 'projects', 'forum', 'aptitude', 'reverse-coding', 'playground', 'materials',
  'news', 'leaderboard', 'open-source', 'team', 'updates', 'recruitments', 'results', 'host', 'contact', 'user']);

const recording = () => {
  if (process.env.INSIGHTS_TRACK === 'on') return true;
  if (process.env.INSIGHTS_TRACK === 'off') return false;
  return Boolean(process.env.RENDER) || process.env.NODE_ENV === 'production';
};

const hourInIndia = (date) => (Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(date)) % 24);

function sectionOf(path) {
  const first = String(path || '').split(/[/?#]/)[1] || '';
  if (!first) return 'home';
  return SECTIONS.has(first) ? first : 'other';
}

// ---------- requests ----------

const startedAt = new Date();
const samples = []; // { at, ms, error, route } for the last hour
let pending = { requests: 0, errors: 0 };

const pruneSamples = () => {
  const cutoff = Date.now() - HOUR_MS;
  let old = 0;
  while (old < samples.length && samples[old].at < cutoff) old += 1;
  if (samples.length - old > MAX_SAMPLES) old = samples.length - MAX_SAMPLES;
  if (old) samples.splice(0, old);
};

function measureRequests(req, res, next) {
  const path = req.path;
  // Live streams stay open for hours, and our own checks would skew the numbers.
  if (req.method === 'OPTIONS' || !path.startsWith('/api/') || /^\/api\/(realtime|health|insights)(\/|$)/.test(path)) return next();
  const start = performance.now();
  res.on('finish', () => {
    // The route's pattern ("/projects/:slug"), never the address with its ids.
    const route = req.route ? `${req.method} ${req.baseUrl}${req.route.path === '/' ? '' : String(req.route.path)}`.replace(' /api', ' ') : '';
    const error = res.statusCode >= 500;
    samples.push({ at: Date.now(), ms: performance.now() - start, error, route });
    if (samples.length > MAX_SAMPLES * 1.1) pruneSamples();
    pending.requests += 1;
    if (error) pending.errors += 1;
  });
  return next();
}

// ---------- processor and event loop ----------

let cpuPercent = null;
let delayMs = null;
let lastCpu = process.cpuUsage();
let lastCpuAt = performance.now();
let loop = null;

function sampleProcess() {
  const used = process.cpuUsage(lastCpu);
  const elapsed = performance.now() - lastCpuAt;
  cpuPercent = Math.round(((used.user + used.system) / 1000 / elapsed) * 100);
  lastCpu = process.cpuUsage();
  lastCpuAt = performance.now();
  if (loop) {
    delayMs = Math.round(loop.percentile(99) / 1e6);
    loop.reset();
  }
}

function memoryLimit() {
  const set = Number(process.env.MEMORY_LIMIT_MB);
  if (set > 0) return set;
  // The limit the host puts on this service, when it sets one.
  const constrained = typeof process.constrainedMemory === 'function' ? process.constrainedMemory() : 0;
  if (constrained > 0 && constrained < 1024 ** 4) return Math.round(constrained / 1024 ** 2);
  return process.env.RENDER ? 512 : null;
}

function serverSnapshot() {
  pruneSamples();
  const sorted = samples.map((s) => s.ms).sort((a, b) => a - b);
  const byRoute = new Map();
  const minutes = Array.from({ length: 60 }, () => 0);
  const now = Date.now();
  samples.forEach((s) => {
    const ago = Math.floor((now - s.at) / 60000);
    if (ago < 60) minutes[59 - ago] += 1;
    if (!s.route) return;
    const r = byRoute.get(s.route) || { route: s.route, count: 0, total: 0, slowest: 0 };
    r.count += 1;
    r.total += s.ms;
    r.slowest = Math.max(r.slowest, s.ms);
    byRoute.set(s.route, r);
  });
  const errors = samples.filter((s) => s.error).length;
  const limit = memoryLimit();
  const usedMb = Math.round(process.memoryUsage().rss / 1024 ** 2);
  return {
    startedAt,
    requestsLastHour: samples.length,
    perMinute: samples.filter((s) => now - s.at < 5 * 60000).length / 5,
    minutes,
    averageMs: sorted.length ? Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length) : null,
    p95Ms: sorted.length ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]) : null,
    errors,
    errorPercent: samples.length ? Math.round((errors / samples.length) * 1000) / 10 : 0,
    slowRoutes: [...byRoute.values()]
      .filter((r) => r.count >= 3)
      .map((r) => ({ route: r.route, count: r.count, averageMs: Math.round(r.total / r.count), slowestMs: Math.round(r.slowest) }))
      .sort((a, b) => b.averageMs - a.averageMs)
      .slice(0, 5),
    memoryMb: usedMb,
    memoryLimitMb: limit,
    memoryPercent: limit ? Math.round((usedMb / limit) * 100) : null,
    cpuPercent,
    delayMs,
  };
}

// ---------- visits ----------

const online = new Map(); // key -> { at, member }
let people = new Map(); // "day|m|id" or "day|v|code" -> { views, sections, first, last }
let days = new Map(); // day -> { views, hours, sections }

// Nobody can turn this back into an address, and it changes every day.
const visitorCode = (day, ip, agent) => crypto.createHmac('sha256', process.env.JWT_SECRET || 'codesphere')
  .update(`visitor|${day}|${ip}|${agent}`).digest('hex').slice(0, 24);

/** ping: the page is still open, but nothing new was viewed. */
function recordVisit({ user, ip, agent, path, ping = false, now = new Date() }) {
  // Admins aren't counted: these numbers are about members and visitors.
  if (!recording() || user?.role === 'admin') return;
  const day = dateInIndia(now);
  const id = user ? `m|${user._id}` : `v|${visitorCode(day, ip, agent)}`;
  const key = `${day}|${id}`;
  if (people.size >= MAX_PEOPLE && !people.has(key)) return;
  online.set(id, { at: now.getTime(), member: Boolean(user) });

  const person = people.get(key) || { views: 0, sections: new Set(), first: now, last: now };
  person.last = now;
  if (!ping) {
    const section = sectionOf(path);
    const hour = hourInIndia(now);
    const total = days.get(day) || { views: 0, hours: {}, sections: {} };
    person.views += 1;
    person.sections.add(section);
    total.views += 1;
    total.hours[hour] = (total.hours[hour] || 0) + 1;
    total.sections[section] = (total.sections[section] || 0) + 1;
    days.set(day, total);
  }
  people.set(key, person);
}

function onlineNow() {
  const cutoff = Date.now() - ONLINE_MS;
  let members = 0;
  let visitors = 0;
  online.forEach((o, key) => {
    if (o.at < cutoff) online.delete(key);
    else if (o.member) members += 1;
    else visitors += 1;
  });
  return { members, visitors };
}

// ---------- saving ----------

async function save() {
  if (!recording()) {
    pending = { requests: 0, errors: 0 };
    return;
  }
  if (!people.size && !days.size && !pending.requests) return;
  const batch = people;
  const totals = days;
  const traffic = pending;
  people = new Map();
  days = new Map();
  pending = { requests: 0, errors: 0 };

  const inc = new Map(); // day -> $inc
  const add = (day, field, n) => {
    if (!inc.has(day)) inc.set(day, {});
    if (n) inc.get(day)[field] = (inc.get(day)[field] || 0) + n;
  };
  const members = [];
  const visitors = [];
  batch.forEach((p, key) => {
    const [day, type, id] = key.split('|');
    if (type === 'm') {
      members.push({
        day,
        op: {
          updateOne: {
            filter: { day, user: id },
            update: {
              $setOnInsert: { firstAt: p.first, expiresAt: new Date(p.first.getTime() + KEEP_DAYS * DAY_MS) },
              $max: { lastAt: p.last },
              $inc: { views: p.views },
              $addToSet: { sections: { $each: [...p.sections] } },
            },
            upsert: true,
          },
        },
      });
    } else {
      visitors.push({
        day,
        op: { updateOne: { filter: { _id: `${day}:${id}` }, update: { $setOnInsert: { expiresAt: new Date(p.first.getTime() + 2 * DAY_MS) } }, upsert: true } },
      });
    }
  });

  // Only people seen for the first time that day raise the day's count.
  const write = async (Model, rows, field) => {
    if (!rows.length) return;
    const result = await Model.bulkWrite(rows.map((r) => r.op), { ordered: false });
    Object.keys(result.upsertedIds || {}).forEach((i) => add(rows[i].day, field, 1));
  };
  await write(DailyActivity, members, 'members');
  await write(DailyVisitor, visitors, 'visitors');

  totals.forEach((t, day) => {
    add(day, 'views', t.views);
    Object.entries(t.hours).forEach(([h, n]) => add(day, `hours.${h}`, n));
    Object.entries(t.sections).forEach(([s, n]) => add(day, `sections.${s}`, n));
  });
  if (traffic.requests) {
    add(dateInIndia(), 'requests', traffic.requests);
    add(dateInIndia(), 'errorCount', traffic.errors);
  }
  const ops = [...inc].map(([day, fields]) => ({
    updateOne: { filter: { _id: day }, update: { $set: { tracked: true }, ...(Object.keys(fields).length ? { $inc: fields } : {}) }, upsert: true },
  }));
  if (ops.length) await DailyStat.bulkWrite(ops, { ordered: false });
}

// One save at a time.
let saving = Promise.resolve();
function flush() {
  saving = saving.then(save).catch((error) => console.error('Saving visits failed:', error.message));
  return saving;
}

function startTraffic() {
  loop = monitorEventLoopDelay({ resolution: 20 });
  loop.enable();
  setInterval(sampleProcess, FLUSH_MS).unref();
  setInterval(flush, FLUSH_MS).unref();
  // The host stops the old copy on every deploy: save the last few visits first.
  process.once('SIGTERM', () => {
    Promise.race([flush(), new Promise((done) => { setTimeout(done, 3000); })]).finally(() => process.exit(0));
  });
}

module.exports = { measureRequests, recordVisit, onlineNow, serverSnapshot, flush, startTraffic, recording, sectionOf, KEEP_DAYS };
