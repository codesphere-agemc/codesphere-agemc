// Keeps /internships-professors up to date: internships every day, professors
// every 30 days. Runs inside the server; OPPORTUNITY_SYNC=off disables it.
// By hand: npm run refresh:opportunities

const { OpportunityRefresh } = require('../models/Opportunity');
const { createReader } = require('./politeFetch');
const { listInternships, syncInternships } = require('./internships');
const { checkProfessors, listProfessors } = require('./professors');
const { checkInternships, checkProfessorList, describe } = require('./opportunityChecks');
const { search } = require('./opportunitySearch');

const DAY = 86400000;
const PARTS = {
  internships: { every: DAY, refresh: syncInternships, list: listInternships, check: checkInternships },
  professors: { every: 30 * DAY, refresh: checkProfessors, list: listProfessors, check: checkProfessorList },
};
const running = new Map();

// Refreshes one part and records how each source did.
function refresh(part, { reader = createReader(), ...options } = {}) {
  if (!running.has(part)) {
    running.set(part, (async () => {
      const startedAt = new Date();
      await OpportunityRefresh.updateOne({ _id: part }, { $set: { startedAt } }, { upsert: true });
      const sources = await PARTS[part].refresh(reader, options);
      const finishedAt = new Date();
      const worked = sources.some((source) => source.ok);
      await OpportunityRefresh.updateOne({ _id: part }, { $set: { finishedAt, sources, ...(worked ? { updatedAt: finishedAt } : {}) } });
      return sources;
    })().finally(() => {
      running.delete(part);
      kept.delete(part);
    }));
  }
  return running.get(part);
}

// Started counts, not finished: a run that crashes isn't tried again at once.
async function isDue(part, now = Date.now()) {
  const last = await OpportunityRefresh.findById(part).lean();
  return !last?.startedAt || now - last.startedAt.getTime() >= PARTS[part].every - 10 * 60 * 1000;
}

const report = (part, sources) => {
  const failed = sources.filter((source) => !source.ok);
  const notes = sources.flatMap((source) => source.notes || []);
  return [
    `${part}: ${sources.reduce((sum, source) => sum + source.count, 0)} from ${sources.length - failed.length} of ${sources.length} sources`,
    ...failed.map((source) => `  failed, kept its last data: ${source.name} (${source.error})`),
    ...notes.map((note) => `  ${note}`),
  ].join('\n');
};

// The last list of each part, so typing in the search box doesn't read the
// database each time.
const KEEP_MS = 60 * 1000;
const kept = new Map();

async function everything(part) {
  const last = kept.get(part);
  if (last && Date.now() - last.at < KEEP_MS) return last;
  const [items, record] = await Promise.all([PARTS[part].list(), OpportunityRefresh.findById(part).select('updatedAt').lean()]);
  // Before the first check, the day the professors' files were collected.
  const updatedAt = record?.updatedAt || (part === 'professors' ? items.reduce((newest, item) => (item.checkedAt > newest ? item.checkedAt : newest), new Date(0)) : null);
  const now = { items, updatedAt, at: Date.now() };
  kept.set(part, now);
  return now;
}

async function list(part, query) {
  const { items, updatedAt } = await everything(part);
  return { ...search(part, items, query), updatedAt };
}

// The automatic checks, in words. Problems are logged, never hidden.
async function verify(part) {
  const checks = PARTS[part].check(await PARTS[part].list());
  return { ok: checks.every(({ bad }) => !bad.length), text: describe(checks) };
}

function startOpportunities() {
  if (process.env.OPPORTUNITY_SYNC === 'off') return;
  const tick = async () => {
    for (const part of Object.keys(PARTS)) {
      try {
        if (!await isDue(part)) continue;
        console.log(`Opportunities ${report(part, await refresh(part))}\n${(await verify(part)).text}`);
      } catch (error) {
        console.error(`Opportunities ${part} failed:`, error.message);
      }
    }
  };
  setTimeout(tick, 45 * 1000).unref();
  setInterval(tick, 30 * 60 * 1000).unref();
}

module.exports = { PARTS, isDue, list, refresh, report, startOpportunities, verify };
