import { formatDate } from './time';

export const FIELDS = {
  AI: 'AI, ML and data science',
  CSE: 'Computer science and IT',
  ECE: 'Electronics (ECE)',
  EE: 'Electrical (EE)',
  ROB: 'Robotics',
  ME: 'Mechanical',
  CE: 'Civil',
  CHE: 'Chemical',
  OTHER: 'Other engineering',
};
// On a card, where there is less room.
export const FIELD_TAGS = { AI: 'AI/ML', CSE: 'CSE', ECE: 'ECE', EE: 'EE', ROB: 'Robotics', ME: 'Mechanical', CE: 'Civil', CHE: 'Chemical', OTHER: 'Engineering' };
export const MODES = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };
export const YEARS = { 1: '1st year', 2: '2nd year', 3: '3rd year', 4: '4th year' };
export const BTECH = { open: 'Open to BTech students', guided: 'Has guided BTech projects', none: 'Not confirmed' };

const DAY = 86400000;

// [3, 4] -> "3rd and 4th year"
export function yearsText(years) {
  if (!years?.length) return 'Year not stated';
  if (years.length === 4) return 'Any year';
  const names = years.map((year) => YEARS[year].replace(' year', ''));
  return `${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} year`;
}

// A deadline is a calendar day on the official page, so it isn't moved to the
// visitor's time zone: count from the visitor's own date to that day. Just after
// that day the site may still be open, because its time zone isn't known.
export function deadlineDay(deadline, now) {
  if (!deadline) return null;
  const day = new Date(deadline).toISOString().slice(0, 10);
  const today = new Date(now);
  const days = (Date.parse(day) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / DAY;
  let left = `${days} day${days === 1 ? '' : 's'} left`;
  if (days === 0) left = 'last day';
  if (days < 0) left = 'check if still open';
  return { date: formatDate(`${day}T12:00:00`), left, soon: days < 7 };
}
