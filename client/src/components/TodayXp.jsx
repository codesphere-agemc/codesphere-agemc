import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import '../css/TodayXp.css';

const number = (n) => Number(n).toLocaleString('en-IN');

// "Today's XP" bar, for signed-in members: how much of the day's full-value XP is
// used. `latest` is the day sent back with an answer, so the bar moves with it.
export default function TodayXp({ latest = null, className = '' }) {
  const [loaded, setLoaded] = useState(null);

  useEffect(() => {
    let cancelled = false;
    apiRequest('/leaderboard/today').then((day) => { if (!cancelled) setLoaded(day); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const day = latest || loaded;
  if (!day) return null;
  const { earned, counted, limit } = day;
  const full = earned >= limit;

  return (
    <div className={`today-xp ${full ? 'is-full' : ''} ${className}`}>
      <div className="today-xp-head">
        <span>Today&apos;s XP</span>
        <strong>{number(counted)}{!full && <small> / {limit}</small>}</strong>
      </div>
      <div className="today-xp-bar" aria-hidden="true">
        <span style={{ width: `${Math.min(100, (earned / limit) * 100)}%` }} />
      </div>
      <p>
        {earned > limit
          ? `You earned ${number(earned)} XP and ${number(counted)} of it counts. Extra XP counts for less until midnight.`
          : full
            ? 'You’ve reached today’s full XP. Extra XP counts for less until midnight.'
            : `The first ${limit} XP of each day count in full. GitHub XP is extra.`}
      </p>
    </div>
  );
}
