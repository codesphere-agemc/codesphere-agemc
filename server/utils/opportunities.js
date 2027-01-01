// Keeps /internships-professors up to date: internships every day, professors
// every 30 days. Runs inside the server; OPPORTUNITY_SYNC=off disables it.
// By hand: npm run refresh:opportunities

const { OpportunityRefresh } = require('../models/Opportunity');
const { createReader } = require('./politeFetch');
const { listInternships, syncInternships } = require('./internships');
const { checkProfessors, listProfessors } = require('./professors');

const DAY = 86400000;
const PARTS = {
  internships: { every: DAY, refresh: syncInternships, list: listInternships },
  professors: { every: 30 * DAY, refresh: checkProfessors, list: listProfessors },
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
    })().finally(() => running.delete(part)));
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

async function list(part) {
  const [items, last] = await Promise.all([PARTS[part].list(), OpportunityRefresh.findById(part).select('updatedAt').lean()]);
  // Before the first check, the date the professors' file was last checked.
  const updatedAt = last?.updatedAt || (part === 'professors' ? items.reduce((newest, item) => (item.checkedAt > newest ? item.checkedAt : newest), new Date(0)) : null);
  return { items, updatedAt };
}

function startOpportunities() {
  if (process.env.OPPORTUNITY_SYNC === 'off') return;
  const tick = async () => {
    for (const part of Object.keys(PARTS)) {
      try {
        if (await isDue(part)) console.log(`Opportunities ${report(part, await refresh(part))}`);
      } catch (error) {
        console.error(`Opportunities ${part} failed:`, error.message);
      }
    }
  };
  setTimeout(tick, 45 * 1000).unref();
  setInterval(tick, 30 * 60 * 1000).unref();
}

module.exports = { PARTS, isDue, list, refresh, report, startOpportunities };
