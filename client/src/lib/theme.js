// Seasonal Winter theme ("Aurora night + frost").
//
// WINTER_SEASON_ON: whether Winter is on for visitors who haven't chosen.
// Set it to false when the season ends; anyone who turned Winter on with the
// navbar switch keeps it until they turn it off.
// index.html reads the same storage key before React loads (keep them in step).
export const WINTER_SEASON_ON = true;
export const THEME_STORAGE_KEY = 'codesphere_theme';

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
