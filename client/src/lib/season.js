import { apiRequest } from './api';

// The half-year race (GET /api/leaderboard/season), shared by the home page
// section, the rewards pop-up and the leaderboard. Cached for 2 minutes per
// signed-in user, since rows show full names only to members.
const CACHE_MS = 2 * 60 * 1000;
let cached = null;

export function loadSeason() {
  const token = localStorage.getItem('codesphere_token') || '';
  if (!cached || cached.token !== token || Date.now() - cached.at > CACHE_MS) {
    const promise = apiRequest('/leaderboard/season').catch((error) => {
      if (cached?.promise === promise) cached = null;
      throw error;
    });
    cached = { token, at: Date.now(), promise };
  }
  return cached.promise;
}

// localStorage key: the pop-up opens once per visitor in each half.
export const rewardsSeenKey = (seasonId) => `codesphere_rewards_seen_${seasonId}`;

export function formatDay(date) {
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

// "158 days left" / "Starts in 8 days".
export function seasonCountdown(season) {
  if (!season) return '';
  if (season.status === 'upcoming') {
    return season.daysToStart <= 1 ? 'Starts tomorrow' : `Starts in ${season.daysToStart} days`;
  }
  return season.daysLeft <= 1 ? 'Last day!' : `${season.daysLeft} days left`;
}

// Every race runs Jan–Jun and Jul–Dec; this is shown even if the API is down.
export const RACE_HALVES = ['January – June', 'July – December'];
