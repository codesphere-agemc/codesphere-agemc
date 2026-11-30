// An event with no end time counts as running for 3 hours after it starts.
const DEFAULT_LENGTH_MS = 3 * 60 * 60 * 1000;

export const EVENT_PHASES = {
  live: { label: 'Happening now', short: 'Live' },
  upcoming: { label: 'Featured · Upcoming', short: 'Upcoming' },
  ended: { label: 'Past events', short: 'Ended' },
};

// 'live' | 'upcoming' | 'ended', based on the start and end time.
export function eventPhase(event, now = Date.now()) {
  const start = new Date(event.date).getTime();
  if (Number.isNaN(start)) return 'ended';
  const endValue = event.endDate ? new Date(event.endDate).getTime() : NaN;
  const end = Number.isNaN(endValue) ? start + DEFAULT_LENGTH_MS : endValue;
  if (now < start) return 'upcoming';
  if (now <= end) return 'live';
  return 'ended';
}

// Live first, then upcoming (soonest first), then ended (newest first).
export function groupEvents(list, now = Date.now()) {
  const time = (e) => new Date(e.date).getTime() || 0;
  const groups = { live: [], upcoming: [], ended: [] };
  list.forEach((e) => groups[eventPhase(e, now)].push(e));
  groups.live.sort((a, b) => time(a) - time(b));
  groups.upcoming.sort((a, b) => time(a) - time(b));
  groups.ended.sort((a, b) => time(b) - time(a));
  return groups;
}
