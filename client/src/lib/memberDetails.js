// Keep the same as server/utils/memberDetails.js.
export const DEPARTMENTS = [
  'Artificial Intelligence',
  'Computer Science and Engineering',
  'Electrical Engineering',
  'Electronics and Communication Engineering',
];
export const MIN_AGE = 15;
export const MAX_AGE = 80;

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n) => String(n).padStart(2, '0');

export const daysIn = (year, month) => new Date(Date.UTC(year || 2000, month || 1, 0)).getUTCDate();

/** The earliest and latest birth dates allowed, as YYYY-MM-DD. */
export function birthDateLimits(now = new Date()) {
  const [year, month, day] = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('-').map(Number);
  const at = (y) => `${y}-${two(month)}-${two(Math.min(day, daysIn(y, month)))}`;
  return { min: at(year - MAX_AGE), max: at(year - MIN_AGE) };
}

export const toDate = (year, month, day) => `${year}-${two(month)}-${two(day)}`;

/** What's wrong with a complete date, or ''. */
export function birthDateProblem(value) {
  if (!value) return 'Choose the day, month and year you were born.';
  const { min, max } = birthDateLimits();
  return value < min || value > max ? `Members have to be ${MIN_AGE} to ${MAX_AGE} years old.` : '';
}
