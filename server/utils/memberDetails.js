// Department and date of birth: every member has to give both. New members give
// them when they sign up; anyone missing one is asked by a pop-up.
// A date of birth can be corrected once, then only by an admin, because it
// decides when a member gets triple XP (utils/birthday.js).
const { dateInIndia } = require('./progress');

// Keep the same as client/src/lib/memberDetails.js.
const DEPARTMENTS = [
  'Artificial Intelligence',
  'Computer Science and Engineering',
  'Electrical Engineering',
  'Electronics and Communication Engineering',
];
const MIN_AGE = 15;
const MAX_AGE = 80;

/** Whether it's a real date (YYYY-MM-DD) for someone aged 15 to 80. */
function isBirthDate(value, today = dateInIndia(new Date(Date.now()))) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  const [year, month, day] = value.split('-').map(Number);
  const [nowYear, nowMonth, nowDay] = today.split('-').map(Number);
  const age = nowYear - year - (nowMonth < month || (nowMonth === month && nowDay < day) ? 1 : 0);
  return age >= MIN_AGE && age <= MAX_AGE;
}

const needsDetails = (user) => user?.role === 'user' && !(user.department?.trim() && isBirthDate(user.dateOfBirth));

const problem = (status, message) => ({ status, message });
const DATE_MESSAGE = `Enter a real date of birth. Members have to be ${MIN_AGE} to ${MAX_AGE} years old.`;

/** What's wrong with a new member's details, or null. */
function newMemberProblem({ department, dateOfBirth }) {
  if (!DEPARTMENTS.includes(department)) return problem(400, 'Choose your department.');
  if (!isBirthDate(dateOfBirth)) return problem(400, DATE_MESSAGE);
  return null;
}

/**
 * Checks a change to a member's own details. Values that stay the same are
 * dropped from `updates` (the profile form sends every field it shows).
 * Returns what's wrong, or null.
 */
function changeProblem(user, updates) {
  for (const field of ['department', 'dateOfBirth']) {
    if (updates[field] === undefined) continue;
    if (typeof updates[field] !== 'string') return problem(400, `${field} must be text.`);
    updates[field] = updates[field].trim();
    if (updates[field] === (user[field] || '')) delete updates[field];
  }
  if (updates.department !== undefined && !DEPARTMENTS.includes(updates.department)) return problem(400, 'Choose your department from the list.');
  if (updates.dateOfBirth === undefined) return null;
  if (!isBirthDate(updates.dateOfBirth)) return problem(400, DATE_MESSAGE);
  if (isBirthDate(user.dateOfBirth)) {
    if (user.birthDateFixed) return problem(403, 'You’ve already corrected your date of birth once. Ask an admin to change it.');
    updates.birthDateFixed = true;
  }
  return null;
}

module.exports = { DEPARTMENTS, isBirthDate, needsDetails, newMemberProblem, changeProblem, DATE_MESSAGE };
