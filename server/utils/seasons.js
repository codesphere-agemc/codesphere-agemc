// Half-year races: January–June (H1) and July–December (H2), in India time.
// A season id looks like "2027-H1". Ids sort as strings in date order.

const FIRST_SEASON = '2027-H1';
const IST = '+05:30';
const DAY_MS = 86400000;

// Shown on the leaderboard, the home page and the rewards pop-up.
const REWARDS = {
  headline: 'Top 3 win a certificate, a badge and exciting prizes',
  note: 'Rewards go by performance: the more XP you earn in the half, the higher you finish.',
  places: [
    { rank: 1, title: 'Champion', emoji: '🥇', badgeId: 'season-champion' },
    { rank: 2, title: 'Runner-up', emoji: '🥈', badgeId: 'season-runner-up' },
    { rank: 3, title: 'Third place', emoji: '🥉', badgeId: 'season-third' },
  ],
};

function parseId(id) {
  const match = /^(\d{4})-H([12])$/.exec(String(id || ''));
  return match ? { year: Number(match[1]), half: Number(match[2]) } : null;
}

// The season a moment falls in, by the calendar date in India.
function seasonIdAt(date = new Date()) {
  const [year, month] = new Date(date)
    .toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
    .split('-')
    .map(Number);
  return `${year}-H${month <= 6 ? 1 : 2}`;
}

// { id, label, start, end }; end is exclusive (the next season's start).
function seasonRange(id) {
  const parsed = parseId(id);
  if (!parsed) return null;
  const { year, half } = parsed;
  const start = new Date(`${year}-${half === 1 ? '01' : '07'}-01T00:00:00${IST}`);
  const end = half === 1
    ? new Date(`${year}-07-01T00:00:00${IST}`)
    : new Date(`${year + 1}-01-01T00:00:00${IST}`);
  return { id, label: `${half === 1 ? 'Jan–Jun' : 'Jul–Dec'} ${year}`, start, end };
}

function nextSeasonId(id) {
  const { year, half } = parseId(id);
  return half === 1 ? `${year}-H2` : `${year + 1}-H1`;
}

function previousSeasonId(id) {
  const { year, half } = parseId(id);
  return half === 2 ? `${year}-H1` : `${year - 1}-H2`;
}

// The race to show now. Before the first season starts, that first season
// is shown as upcoming.
function currentSeason(now = new Date()) {
  const liveId = seasonIdAt(now);
  const id = liveId < FIRST_SEASON ? FIRST_SEASON : liveId;
  const range = seasonRange(id);
  const upcoming = now < range.start;
  return {
    ...range,
    status: upcoming ? 'upcoming' : 'live',
    daysLeft: upcoming ? null : Math.max(0, Math.ceil((range.end - now) / DAY_MS)),
    daysToStart: upcoming ? Math.ceil((range.start - now) / DAY_MS) : 0,
  };
}

// Finished seasons, oldest first (never before FIRST_SEASON).
function finishedSeasonIds(now = new Date()) {
  const ids = [];
  for (let id = FIRST_SEASON; seasonRange(id).end <= now; id = nextSeasonId(id)) ids.push(id);
  return ids;
}

module.exports = {
  FIRST_SEASON,
  REWARDS,
  seasonIdAt,
  seasonRange,
  nextSeasonId,
  previousSeasonId,
  currentSeason,
  finishedSeasonIds,
};
