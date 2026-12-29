import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import RaceShare from './RaceShare';
import { useAuth } from '../context/AuthContext';
import { isBirthday, todayInIndia } from '../lib/birthday';
import { formatDay, loadSeason, rewardsSeenKey, seasonCountdown } from '../lib/season';
import '../css/SeasonRace.css';

const PLACE_PERKS = ['Certificate', 'Badge', 'Prize'];

// The half-year race rewards, as a dialog. `data` is GET /leaderboard/season.
export function RewardsDialog({ data, onClose }) {
  const dialogRef = useRef(null);
  const primaryRef = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    primaryRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab' || !dialogRef.current) return;
      // Keep keyboard focus inside the dialog.
      const items = dialogRef.current.querySelectorAll('a[href], button:not([disabled])');
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [onClose]);

  const { season, rewards, xpPerMergedPR = 60 } = data;
  const upcoming = season.status === 'upcoming';

  return (
    <div className="sr-backdrop" onClick={onClose} role="presentation">
      <div
        ref={dialogRef}
        className="sr-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sr-dialog-title"
        aria-describedby="sr-dialog-lead"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="sr-dialog-close" onClick={onClose} aria-label="Close">
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>

        <div className="sr-dialog-head">
          <span className="sr-trophy" aria-hidden="true">🏆</span>
          <span className="sr-eyebrow">Half-year race · {season.label}</span>
          <h2 id="sr-dialog-title">
            {upcoming ? `The race starts ${formatDay(season.start)}` : `The ${season.label} race is on!`}
          </h2>
          <p id="sr-dialog-lead" className="sr-lead">
            This year we&apos;re giving <strong>prizes to the top 3</strong>. Grab your spot!
          </p>
          <span className="sr-countdown"><i className="bi bi-hourglass-split" aria-hidden="true" /> {seasonCountdown(season)}</span>
        </div>

        <ol className="sr-places">
          {rewards.places.map((place) => (
            <li key={place.rank} className={`sr-place place-${place.rank}`}>
              <span className="sr-place-medal" aria-hidden="true">{place.emoji}</span>
              <strong>{place.title}</strong>
              <span>{PLACE_PERKS.join(' · ')}</span>
            </li>
          ))}
        </ol>

        <p className="sr-note"><i className="bi bi-graph-up-arrow" aria-hidden="true" /> {rewards.note}</p>

        <div className="sr-github">
          <i className="bi bi-github" aria-hidden="true" />
          <div>
            <strong>Contribute on GitHub = 2× XP</strong>
            <span>Every merged pull request to CodeSphere earns {xpPerMergedPR} XP, double a Hard bug (30 XP).</span>
          </div>
        </div>

        <p className="sr-halves">Two races every year: <strong>January – June</strong> and <strong>July – December</strong>.</p>

        <div className="sr-actions">
          <Link ref={primaryRef} to="/leaderboard#race" className="btn btn-gold" onClick={onClose}>
            <i className="bi bi-trophy-fill" aria-hidden="true" /> View the race
          </Link>
          <button type="button" className="sr-later" onClick={onClose}>Maybe later</button>
        </div>
        <RaceShare data={data} up />
      </div>
    </div>
  );
}

// Home page: opens by itself once per visitor in each half-year race.
export default function RewardsPopup() {
  const { user } = useAuth();
  const birthday = isBirthday(user?.dateOfBirth, todayInIndia()); // it waits until tomorrow
  const [data, setData] = useState(null);

  useEffect(() => {
    if (birthday) return undefined;
    let alive = true;
    let timer;
    loadSeason()
      .then((result) => {
        if (!alive || !result?.season) return;
        if (localStorage.getItem(rewardsSeenKey(result.season.id))) return;
        // Let the page settle first.
        timer = setTimeout(() => {
          if (!alive) return;
          localStorage.setItem(rewardsSeenKey(result.season.id), new Date().toISOString());
          setData(result);
        }, 1800);
      })
      .catch(() => {});
    return () => { alive = false; clearTimeout(timer); };
  }, [birthday]);

  const close = useCallback(() => setData(null), []);

  return data ? <RewardsDialog data={data} onClose={close} /> : null;
}
