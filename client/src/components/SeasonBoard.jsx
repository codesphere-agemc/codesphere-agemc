import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProfileAvatar from './ProfileAvatar';
import RaceShare from './RaceShare';
import { RewardsDialog } from './RewardsPopup';
import { formatDay, loadSeason, seasonCountdown } from '../lib/season';
import '../css/SeasonRace.css';

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

function Avatar({ row, size = 'md' }) {
  return (
    <span className={`lb-avatar lb-avatar-${size} ${row.avatar ? 'has-photo' : ''} sr-avatar`} aria-hidden="true">
      <ProfileAvatar user={row} name={row.name} fallback={row.initials} loading="lazy" />
    </span>
  );
}

// A row opens the member's public profile when they have a username.
function RowLink({ row, className, children }) {
  const label = `${row.name}, rank ${row.rank}, ${row.xp} XP this half`;
  return row.username ? (
    <Link to={`/user/${encodeURIComponent(row.username)}`} className={className} aria-label={label}>{children}</Link>
  ) : (
    <div className={className} aria-label={label} role="group">{children}</div>
  );
}

// Banner shown above every leaderboard view: current race, rewards, 2× GitHub XP.
export function SeasonBanner({ onOpenRace }) {
  const [data, setData] = useState(null);
  const [showRewards, setShowRewards] = useState(false);
  const close = useCallback(() => setShowRewards(false), []);

  useEffect(() => {
    let alive = true;
    loadSeason().then((d) => alive && setData(d)).catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!data?.season) return null;
  const { season } = data;
  return (
    <>
      <div className="sr-banner" role="note">
        <span className="sr-banner-trophy" aria-hidden="true">🏆</span>
        <div className="sr-banner-text">
          <strong>
            {season.status === 'upcoming' ? `${season.label} race starts ${formatDay(season.start)}` : `${season.label} race is live`}
            <span className="sr-banner-count">{seasonCountdown(season)}</span>
          </strong>
          <span>Top 3 win a certificate, a badge &amp; exciting prizes. Rewards go by performance. Grab your spot!</span>
        </div>
        <div className="sr-banner-actions">
          {onOpenRace && (
            <button type="button" className="btn btn-gold" onClick={onOpenRace}>View the race</button>
          )}
          <button type="button" className="sr-later" onClick={() => setShowRewards(true)}>
            <i className="bi bi-gift" aria-hidden="true" /> Rewards
          </button>
        </div>
      </div>
      {showRewards && <RewardsDialog data={data} onClose={close} />}
    </>
  );
}

// The "Half-year race" tab: XP earned in the current half only.
export default function SeasonBoard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    loadSeason()
      .then((d) => { if (alive) { setError(''); setData(d); } })
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, []);

  if (error) return <div className="lb-empty" role="alert"><p>{error}</p></div>;
  if (!data) {
    return (
      <div className="lb-list" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="lb-row lb-skeleton" />)}
      </div>
    );
  }

  const { season, rows, me, total, pastWinners = [], xpPerMergedPR = 60 } = data;
  const upcoming = season.status === 'upcoming';

  return (
    <div className="sr-board">
      <div className="sr-board-head">
        <div>
          <h2><i className="bi bi-trophy-fill" aria-hidden="true" /> Half-year race · {season.label}</h2>
          <p>
            Ranks the XP earned from {formatDay(season.start)} to {formatDay(new Date(new Date(season.end) - 1))}.
            Two races every year: January – June and July – December (India time).
          </p>
        </div>
        <span className={`sr-board-count ${upcoming ? 'is-soon' : 'is-live'}`}>{seasonCountdown(season)}</span>
      </div>
      <RaceShare data={data} className="sr-board-share" />

      <ol className="sr-places sr-places-inline">
        {data.rewards.places.map((place) => (
          <li key={place.rank} className={`sr-place place-${place.rank}`}>
            <span className="sr-place-medal" aria-hidden="true">{place.emoji}</span>
            <strong>{place.title}</strong>
            <span>Certificate · Badge · Prize</span>
          </li>
        ))}
      </ol>

      <div className="sr-github sr-github-inline">
        <i className="bi bi-github" aria-hidden="true" />
        <div>
          <strong>Contribute on GitHub = 2× XP</strong>
          <span>Each merged pull request to CodeSphere earns {xpPerMergedPR} XP in the race, by the date it&apos;s merged.</span>
        </div>
      </div>

      {data.signedIn ? (
        me ? (
          <p className="sr-board-me">
            Your rank: <strong>#{me.rank}</strong> of {total} · {me.xp} XP this half
            {me.githubXp > 0 && <> (incl. {me.githubXp} from GitHub)</>}
          </p>
        ) : (
          <p className="sr-board-me">
            {upcoming ? 'The race hasn’t started yet. ' : 'You haven’t earned XP this half yet. '}
            <Link to="/playground#debugging-arena">Fix today&apos;s bug</Link> to get on the board.
          </p>
        )
      ) : (
        <p className="sr-board-me"><Link to="/login">Sign in</Link> and earn XP to join the race.</p>
      )}

      {upcoming && (
        <div className="lb-empty">
          <div className="lb-empty-emoji" aria-hidden="true">🏁</div>
          <h2>The race opens on {formatDay(season.start)}</h2>
          <p>The XP you earn from that day on counts. This year the top 3 win prizes, so grab your spot!</p>
        </div>
      )}

      {!upcoming && rows.length === 0 && (
        <div className="lb-empty">
          <div className="lb-empty-emoji" aria-hidden="true">🏁</div>
          <h2>No one has scored yet</h2>
          <p>Be the first: fix today&apos;s bug, solve a challenge or get a pull request merged.</p>
          <Link to="/playground#debugging-arena" className="btn btn-gold">Start now</Link>
        </div>
      )}

      {rows.length > 0 && (
        <ol className="lb-list">
          {rows.map((row, i) => (
            <li key={`${i}-${row.name}`}>
              <RowLink
                row={row}
                className={`lb-row ${row.isMe ? 'is-me' : ''} ${row.rank <= 3 ? `sr-row-top place-${row.rank}` : ''}`}
              >
                <span className="lb-rank">{MEDALS[row.rank] || `#${row.rank}`}</span>
                <Avatar row={row} />
                <span className="lb-who">
                  <strong>
                    {row.name}
                    {row.isMe && <span className="lb-you">You</span>}
                  </strong>
                  <span>{row.year || 'Member'}{row.githubXp > 0 && <> · <i className="bi bi-github" aria-hidden="true" /> {row.githubXp} XP</>}</span>
                </span>
                <span className="lb-metric">
                  <strong>{row.xp} XP</strong>
                  <span>this half</span>
                </span>
              </RowLink>
            </li>
          ))}
        </ol>
      )}
      {total > rows.length && <p className="lb-footnote">Showing the top {rows.length} of {total} players.</p>}

      {pastWinners.length > 0 && (
        <section className="sr-past" aria-labelledby="sr-past-title">
          <h3 id="sr-past-title"><i className="bi bi-award-fill" aria-hidden="true" /> Past winners</h3>
          {pastWinners.map((result) => (
            <div key={result.season} className="sr-past-season">
              <h4>{result.label}</h4>
              <ol>
                {result.winners.map((w) => (
                  <li key={`${w.rank}-${w.name}`} className={w.isMe ? 'is-me' : ''}>
                    <span aria-hidden="true">{MEDALS[w.rank]}</span>
                    <Avatar row={w} size="sm" />
                    <strong>{w.name}</strong>
                    <span>{w.xp} XP</span>
                  </li>
                ))}
                {result.winners.length === 0 && <li>No one scored in this race.</li>}
              </ol>
            </div>
          ))}
        </section>
      )}

      <p className="sr-fine">
        Winners are locked in when the half ends and get the Half-year Champion, Runner-up or Third place badge.
        Players with equal XP share a rank. Admins may remove points or players who cheat.
      </p>
    </div>
  );
}
