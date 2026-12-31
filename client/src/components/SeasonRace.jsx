import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProfileAvatar from './ProfileAvatar';
import { RewardsDialog } from './RewardsPopup';
import { formatDay, loadSeason, seasonCountdown } from '../lib/season';
import '../css/SeasonRace.css';

const REPO_URL = 'https://github.com/codesphere-agemc/codesphere-agemc';
const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

// Home page: the half-year race, its rewards and the 2× GitHub XP rule.
export default function SeasonRace() {
  const [data, setData] = useState(undefined);
  const [showRewards, setShowRewards] = useState(false);
  const closeRewards = useCallback(() => setShowRewards(false), []);

  useEffect(() => {
    let alive = true;
    loadSeason().then((d) => alive && setData(d)).catch(() => alive && setData(null));
    return () => { alive = false; };
  }, []);

  const season = data?.season;
  const upcoming = season?.status === 'upcoming';
  const top = (data?.rows || []).filter((r) => r.rank <= 3).slice(0, 3);
  const isSecondHalf = season?.id?.endsWith('H2');

  return (
    <section className="sr-section" aria-labelledby="sr-title">
      <div className="container">
        <div className="sr-head">
          <span className="section-eyebrow">
            <span className="section-eyebrow-line" />
            HALF-YEAR RACE{season ? ` · ${season.label.toUpperCase()}` : ''}
          </span>
          <h2 id="sr-title" className="sr-title">
            Climb the board. <span className="gold-text">Win real rewards.</span>
          </h2>
          <p className="sr-sub">
            This year we&apos;re giving <strong>prizes to the top 3</strong> of every half. Grab your spot!
          </p>
        </div>

        <div className="sr-grid">
          <div className="sr-card sr-card-main">
            <div className="sr-halves-track" aria-label="Two races every year">
              <span className={season && !isSecondHalf ? 'is-now' : ''}>
                <i className="bi bi-1-circle-fill" aria-hidden="true" /> January – June
              </span>
              <span className={isSecondHalf ? 'is-now' : ''}>
                <i className="bi bi-2-circle-fill" aria-hidden="true" /> July – December
              </span>
            </div>

            {season && (
              <p className="sr-status">
                <span className={`sr-dot ${upcoming ? 'is-soon' : 'is-live'}`} aria-hidden="true" />
                {upcoming ? `Race starts ${formatDay(season.start)}` : `${season.label} race is live`}
                <strong>{seasonCountdown(season)}</strong>
              </p>
            )}

            <ol className="sr-places sr-places-inline">
              {[
                { rank: 1, emoji: '🥇', title: 'Champion' },
                { rank: 2, emoji: '🥈', title: 'Runner-up' },
                { rank: 3, emoji: '🥉', title: 'Third place' },
              ].map((place) => (
                <li key={place.rank} className={`sr-place place-${place.rank}`}>
                  <span className="sr-place-medal" aria-hidden="true">{place.emoji}</span>
                  <strong>{place.title}</strong>
                  <span>Certificate · Badge · Prize</span>
                </li>
              ))}
            </ol>

            <p className="sr-note">
              <i className="bi bi-graph-up-arrow" aria-hidden="true" />
              Rewards go by performance: the XP you earn all through the half counts. Fix bugs, solve challenges,
              practise   aptitude, build projects and contribute on GitHub.
            </p>

            <div className="sr-actions">
              <Link to="/leaderboard#race" className="btn btn-gold">
                <i className="bi bi-trophy-fill" aria-hidden="true" /> View the race
              </Link>
              <button type="button" className="sr-later" onClick={() => setShowRewards(true)} disabled={!data}>
                <i className="bi bi-gift" aria-hidden="true" /> Rewards
              </button>
            </div>
          </div>

          <div className="sr-side">
            <div className="sr-card sr-github sr-github-card">
              <i className="bi bi-github" aria-hidden="true" />
              <div>
                <span className="sr-2x">2× XP</span>
                <strong>Contribute on GitHub</strong>
                <span>
                  Every merged pull request to the CodeSphere website earns <b>{data?.xpPerMergedPR ?? 60} XP</b>,
                  double the biggest reward for solving a problem.
                </span>
                <a href={REPO_URL} target="_blank" rel="noreferrer" className="sr-link">
                  Open the repo <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="sr-card sr-top">
              <h3><i className="bi bi-bar-chart-fill" aria-hidden="true" /> {upcoming ? 'Be first on the board' : 'Top 3 right now'}</h3>
              {data === undefined && <div className="sr-top-skeleton" aria-busy="true" />}
              {data && !upcoming && top.length > 0 && (
                <ol className="sr-top-list">
                  {top.map((row) => (
                    <li key={`${row.rank}-${row.name}`} className={row.isMe ? 'is-me' : ''}>
                      <span className="sr-top-medal" aria-hidden="true">{MEDALS[row.rank]}</span>
                      <span className="sr-top-avatar" aria-hidden="true">
                        <ProfileAvatar user={row} name={row.name} fallback={row.initials} loading="lazy" />
                      </span>
                      <span className="sr-top-name">{row.name}{row.isMe && <em> (you)</em>}</span>
                      <strong>{row.xp} XP</strong>
                    </li>
                  ))}
                </ol>
              )}
              {data && (upcoming || top.length === 0) && (
                <p className="sr-top-empty">
                  {upcoming
                    ? `The ${season.label} race opens on ${formatDay(season.start)}. Your XP counts from day one.`
                    : 'No one has scored yet this half. Earn XP today and take first place.'}
                </p>
              )}
              {data?.me && (
                <p className="sr-top-me">Your rank: <strong>#{data.me.rank}</strong> with {data.me.xp} XP</p>
              )}
              {data === null && <p className="sr-top-empty">The race board is loading slowly. Check the leaderboard.</p>}
            </div>
          </div>
        </div>
      </div>

      {showRewards && data && <RewardsDialog data={data} onClose={closeRewards} />}
    </section>
  );
}
