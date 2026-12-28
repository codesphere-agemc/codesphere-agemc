// Birthdays, India time. The server has the last word (server/utils/birthday.js).
export const todayInIndia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const isLeap = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** 29 February is celebrated on the 28th in other years. */
export function isBirthday(dateOfBirth, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth || '')) return false;
  const born = dateOfBirth.slice(5);
  return born === today.slice(5) || (born === '02-29' && today.endsWith('-02-28') && !isLeap(Number(today.slice(0, 4))));
}

/** '03-10' or '2027-03-10' as '10 March'. */
export const dayAndMonth = (date) => new Date(`2000-${date.slice(-5)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// No party during a timed test, or while someone is being checked in.
export const isBusyPage = (pathname) => /^\/(aptitude\/exam|check-in)\/|\/check-in$/.test(pathname);

export const firstNameOf = (user) => (user?.name || '').trim().split(/\s+/)[0] || 'friend';

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
