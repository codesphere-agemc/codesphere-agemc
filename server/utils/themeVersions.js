const SiteSetting = require('../models/SiteSetting');

// Look versions of the site that visitors can switch between from the navbar.
// Admins always see every version (to preview it); everyone else sees only the
// active ones. Keep the ids in step with VERSIONS in client/src/lib/theme.js.
const THEME_VERSION_IDS = ['default', 'christmas', 'winter'];
const KEY = 'themeVersions';

// Before an admin saves anything: Default and Christmas are live, Christmas is
// what first-time visitors see, and Winter is admin-only.
const DEFAULT_CONFIG = Object.freeze({
  active: ['default', 'christmas'],
  defaultVersion: 'christmas',
});

// Keeps only known ids, in catalogue order, and makes sure the default for
// new visitors is one of the active versions.
function normalize(value = {}) {
  const wanted = Array.isArray(value.active) ? value.active : DEFAULT_CONFIG.active;
  const active = THEME_VERSION_IDS.filter((id) => wanted.includes(id));
  const defaultVersion = active.includes(value.defaultVersion) ? value.defaultVersion : active[0];
  return { active, defaultVersion };
}

async function getThemeConfig() {
  const doc = await SiteSetting.findOne({ key: KEY }).lean();
  const config = normalize(doc ? doc.value : DEFAULT_CONFIG);
  // A stored config with nothing active is never written, but don't serve one.
  return config.active.length ? { ...config, updatedAt: doc?.updatedAt || null } : { ...DEFAULT_CONFIG, updatedAt: null };
}

// Returns { error } for input an admin can fix, otherwise the saved config.
async function saveThemeConfig(body = {}, adminId = null) {
  const active = Array.isArray(body.active) ? body.active : null;
  if (!active) return { error: 'Send the list of active versions.' };
  const unknown = active.filter((id) => !THEME_VERSION_IDS.includes(id));
  if (unknown.length) return { error: `Unknown version: ${unknown.join(', ')}.` };

  const config = normalize({ active, defaultVersion: body.defaultVersion });
  if (!config.active.length) return { error: 'Keep at least one version active, so the site has a look to show.' };
  if (body.defaultVersion && body.defaultVersion !== config.defaultVersion) {
    return { error: 'The version new visitors see must be one of the active versions.' };
  }

  const doc = await SiteSetting.findOneAndUpdate(
    { key: KEY },
    { $set: { value: config, updatedBy: adminId } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean();
  return { config: { ...config, updatedAt: doc.updatedAt } };
}

module.exports = { THEME_VERSION_IDS, DEFAULT_CONFIG, normalize, getThemeConfig, saveThemeConfig };
