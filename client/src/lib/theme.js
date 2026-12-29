// Site versions: looks of the whole site that visitors switch between from the
// navbar. Admins turn each one on or off for everyone at /admin/site-versions
// (server: utils/themeVersions.js, keep the ids in step). Admins can always
// switch to every version, to preview one before turning it on.
//
// dataTheme is what <html data-theme> gets: 'winter' is the aurora theme in
// css/winter.css, 'snowfall' the snowy-day theme in css/WinterTheme.css.
export const VERSIONS = [
  {
    id: 'default',
    label: 'Default',
    icon: 'bi-sun',
    dataTheme: null,
    description: 'The everyday CodeSphere look: campus video and warm orange.',
  },
  {
    id: 'christmas',
    label: 'Christmas',
    icon: 'bi-tree',
    dataTheme: 'winter',
    description: 'Aurora night sky with 3D snow; trees, Santa and fairy lights from 1 Dec to 6 Jan.',
  },
  {
    id: 'winter',
    label: 'Winter',
    icon: 'bi-snow',
    dataTheme: 'snowfall',
    description: 'Snowy campus video, falling snow, the winter logo and music on the home page.',
  },
];
export const VERSION_IDS = VERSIONS.map((v) => v.id);
export const versionById = (id) => VERSIONS.find((v) => v.id === id) || VERSIONS[0];

// Until the server answers (or if it can't), and matching its own default:
// Default and Christmas are live, Christmas is what first-time visitors see.
export const FALLBACK_CONFIG = { active: ['default', 'christmas'], defaultVersion: 'christmas' };

// THEME_STORAGE_KEY: the version this visitor picked.
// APPLIED_STORAGE_KEY: the version last shown, read by index.html before React
// loads so the page never flashes another look (keep them in step).
// CONFIG_STORAGE_KEY: the last list of active versions from the server.
export const THEME_STORAGE_KEY = 'codesphere_theme_version';
export const APPLIED_STORAGE_KEY = 'codesphere_theme_applied';
export const CONFIG_STORAGE_KEY = 'codesphere_theme_config';
// Before versions existed the switch saved 'winter' (meaning today's Christmas
// version) or 'default' here.
export const LEGACY_STORAGE_KEY = 'codesphere_theme';

// The version to show: the visitor's pick if they may use it, else the
// first-visit default, else the first version they may use.
export function resolveVersion(picked, available, defaultVersion) {
  if (available.includes(picked)) return picked;
  if (available.includes(defaultVersion)) return defaultVersion;
  return available[0] || 'default';
}

// Christmas decorations (trees, snowman, gifts, Santa, the cake greeting) are
// part of the Winter theme only during the festive season: 1 Dec - 6 Jan.
// 'auto' follows those dates; true or false forces them on or off.
export const FESTIVE = 'auto';

export function isFestiveSeason(date = new Date()) {
  if (FESTIVE !== 'auto') return FESTIVE;
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 6);
}

// Pages where falling snow would get in the way: editors, exams, timed practice.
const NO_SNOW = [
  /^\/playground/,
  /^\/reverse-coding\/[^/]+/,
  /^\/aptitude\/(exam|practice|daily)/,
  /^\/debug/,
  /^\/admin/,
  /^\/host\/submit/,
];

export const snowAllowed = (pathname) => !NO_SNOW.some((re) => re.test(pathname));

export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Weak devices and data-saver mode get a still CSS aurora instead of WebGL.
export function lowPower() {
  const conn = navigator.connection;
  if (conn?.saveData) return true;
  if ((navigator.hardwareConcurrency || 8) <= 4) return true;
  try {
    const canvas = document.createElement('canvas');
    return !(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return true;
  }
}

export const isPhone = () => window.matchMedia?.('(max-width: 767px)').matches;
