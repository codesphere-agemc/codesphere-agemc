import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { apiRequest } from '../lib/api';
import { loadBadgeCatalog } from '../lib/badges';
import OpenSourceContributors from '../components/OpenSourceContributors';
import SeasonBoard, { SeasonBanner } from '../components/SeasonBoard';
import ProfileAvatar from '../components/ProfileAvatar';
import TodayXp from '../components/TodayXp';
import { DAILY_LIMIT, DAILY_MOST } from '../lib/xp';
import '../css/MemberLink.css';
import '../css/Leaderboard.css';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
const AVATAR_COLORS = ['#F05A36', '#2875A8', '#16A34A', '#7C3AED', '#D97706', '#0891B2', '#DB2777', '#4F46E5'];
const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

// Keep in sync with server/utils/progress.js.
const BUG_XP = [
  ['Beginner', 10],
  ['Easy', 15],
  ['Medium', 20],
  ['Hard', 30],
];
const STREAK_BONUS_PER_DAY = 2;
const STREAK_BONUS_CAP = 20;
// From the formula in server/utils/xpLimit.js.
const DAY_EXAMPLES = [[250, 250], [300, 270], [500, 279], [1000, 282], [5000, 283]];

function avatarColor(text) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function memberSince(date) {
  return date
    ? new Date(date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
    : '—';
}

// Profile photo, or coloured initials when there is none (or it fails to load).
function Avatar({ row, size = 'md' }) {
  const hasPhoto = Boolean(row.avatar);
  return (
    <span
      className={`lb-avatar lb-avatar-${size} ${hasPhoto ? 'has-photo' : ''}`}
      style={{ background: avatarColor(row.initials + row.year) }}
      aria-hidden="true"
    >
      <ProfileAvatar user={row} name={row.name} fallback={row.initials} loading="lazy" />
    </span>
  );
}

// Up to 3 pinned badges, shown as emojis after a student's name.
function Showcase({ row, catalog }) {
  if (!catalog || !row.showcase?.length) return null;
  const byId = new Map(catalog.badges.map((b) => [b.id, b]));
  const pins = row.showcase.map((id) => byId.get(id)).filter(Boolean);
  if (!pins.length) return null;
  return (
    <span className="lb-showcase">
      {pins.map((badge) => (
        <span key={badge.id} title={badge.name} role="img" aria-label={badge.name}>{badge.emoji}</span>
      ))}
    </span>
  );
}

function Metric({ sort, row }) {
  return sort === 'streak' ? (
    <>
      <strong>{row.streak} 🔥</strong>
      <span>{row.xp} XP</span>
    </>
  ) : (
    <>
      <strong>{row.xp} XP</strong>
      <span>{row.streak} 🔥 streak</span>
    </>
  );
}

function Podium({ rows, sort, onOpen, catalog }) {
  // Visual order: 2nd, 1st, 3rd.
  const order = [rows[1], rows[0], rows[2]].filter(Boolean);
  return (
    <div className="lb-podium">
      {order.map((row, i) => (
        <button
          type="button"
          key={`${i}-${row.name}`}
          className={`lb-podium-spot place-${row.rank} ${row.isMe ? 'is-me' : ''}`}
          onClick={() => onOpen(row)}
          aria-label={`View ${row.name}'s profile, rank ${row.rank}`}
        >
          <span className="lb-medal" aria-hidden="true">{MEDALS[row.rank] || `#${row.rank}`}</span>
          <Avatar row={row} size="lg" />
          <strong className="lb-podium-name">{row.name}</strong>
          <span className="lb-podium-year">{row.level?.emoji} {row.year}</span>
          <Showcase row={row} catalog={catalog} />
          <div className="lb-podium-metric">
            <Metric sort={sort} row={row} />
          </div>
          <div className="lb-podium-block">
            <span>#{row.rank}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

function Spotlight({ spotlight, onOpen }) {
  const cards = [
    { key: 'xp', title: 'XP Champion', icon: 'bi-trophy-fill', value: (r) => `${r.xp} XP` },
    { key: 'streak', title: 'Streak Leader', icon: 'bi-fire', value: (r) => `${r.streak}-day streak 🔥` },
    { key: 'bestStreak', title: 'All-time Best Streak', icon: 'bi-award-fill', value: (r) => `${r.bestStreak} days in a row` },
  ].filter((card) => spotlight?.[card.key]);

  if (!cards.length) return null;

  return (
    <section className="lb-spotlight" aria-label="Spotlight">
      {cards.map((card) => {
        const row = spotlight[card.key];
        return (
          <button
            type="button"
            key={card.key}
            className={`lb-spot lb-spot-${card.key}`}
            onClick={() => onOpen(row)}
            aria-label={`${card.title}: ${row.name}. View profile`}
          >
            <span className="lb-spot-title">
              <i className={`bi ${card.icon}`} aria-hidden="true" /> {card.title}
            </span>
            <span className="lb-spot-body">
              <Avatar row={row} />
              <span className="lb-spot-who">
                <strong>{row.name}{row.isMe ? ' (You)' : ''}</strong>
                <span>{row.year}</span>
              </span>
            </span>
            <span className="lb-spot-value">{card.value(row)}</span>
          </button>
        );
      })}
    </section>
  );
}

function ProfileModal({ row, onClose, catalog }) {
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const byId = new Map((catalog?.badges || []).map((b) => [b.id, b]));
  const earned = (row.badges || []).map((id) => byId.get(id)).filter(Boolean);
  const pinned = new Set(row.showcase || []);
  // Pinned badges first.
  earned.sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));
  const totalBadges = (catalog?.badges || []).filter((b) => b.type !== 'coming-soon').length;
  const xpSegments = [
    { key: 'debug', label: 'Bugs', icon: 'bi-bug-fill', xp: row.debugXp || 0, color: '#FF6B4A', always: true },
    { key: 'challenge', label: 'Challenges', icon: 'bi-code-square', xp: row.challengeXp || 0, color: '#0EA5E9', always: true },
    { key: 'reverse', label: 'Reverse Coding', icon: 'bi-terminal', xp: row.reverseXp || 0, color: '#8B5CF6', always: true },
    { key: 'aptitude', label: 'Aptitude', icon: 'bi-calculator', xp: row.aptitudeXp || 0, color: '#10B981', always: false },
    { key: 'project', label: 'Projects', icon: 'bi-kanban', xp: row.projectXp || 0, color: '#F59E0B', always: false },
    { key: 'hunt', label: 'Treasure hunt', icon: 'bi-compass', xp: row.huntXp || 0, color: '#0891B2', always: false },
    { key: 'github', label: 'GitHub', icon: 'bi-github', xp: row.githubXp || 0, color: '#24292F', always: false },
    { key: 'birthday', label: 'Birthday bonus', icon: 'bi-cake2', xp: row.birthdayXp || 0, color: '#DB2777', always: false },
  ];
  const visibleXpSegments = xpSegments.filter((s) => s.always || s.xp > 0);
  const xpBarTotal = xpSegments.reduce((sum, s) => sum + s.xp, 0) || row.xp || 0;

  return (
    <div className="lb-modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="lb-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lb-modal-name"
        onClick={(e) => e.stopPropagation()}
      >
        <button ref={closeRef} type="button" className="lb-modal-close" onClick={onClose} aria-label="Close profile">
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>

        <div className="lb-modal-head">
          <Avatar row={row} size="lg" />
          <div>
            <h2 id="lb-modal-name">
              <Link
                to={`/user/${encodeURIComponent(row.username || row.id)}`}
                className="member-profile-link"
                style={{ color: 'inherit', textDecoration: 'none' }}
              >
                {row.name}
              </Link>
              {row.isMe && <span className="lb-you">You</span>}
            </h2>
            {row.level && (
              <p className="lb-modal-level">{row.level.emoji} {row.level.name}</p>
            )}
            <p>{row.year} · {row.college}</p>
            <p className="lb-modal-since">
              <i className="bi bi-calendar3" aria-hidden="true" /> Member since {memberSince(row.memberSince)}
            </p>
            <p style={{ marginTop: '8px' }}>
              <Link
                to={`/user/${encodeURIComponent(row.username || row.id)}`}
                className="member-profile-link"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--gold, #F05A36)',
                  textDecoration: 'none',
                }}
              >
                <i className="bi bi-person-circle" aria-hidden="true" /> View Public Profile →
              </Link>
            </p>
          </div>
        </div>

        <div className="lb-modal-ranks">
          <div>
            <span>XP rank</span>
            <strong>#{row.ranks?.xp}</strong>
          </div>
          <div>
            <span>Streak rank</span>
            <strong>#{row.ranks?.streak}</strong>
          </div>
        </div>

        <div className="lb-modal-stats">
          <div><strong>{row.xp}</strong><span>total XP</span></div>
          <div><strong>{row.streak} 🔥</strong><span>current streak</span></div>
          <div><strong>{row.bestStreak}</strong><span>best streak</span></div>
          <div><strong>{row.bugsFixed}</strong><span>bugs fixed</span></div>
          <div><strong>{row.accuracy}%</strong><span>bug accuracy</span></div>
          <div><strong>{row.challengesSolved}</strong><span>challenges</span></div>
        </div>

        <div className="lb-modal-xp">
          <div className="lb-modal-xp-label">
            {visibleXpSegments.map((seg) => (
              <span key={seg.key} className="lb-xp-pill">
                <i className={`bi ${seg.icon}`} style={{ color: seg.color }} aria-hidden="true" />
                {seg.label} <strong>{seg.xp} XP</strong>
              </span>
            ))}
          </div>
          <div className="lb-modal-xp-bar" aria-hidden="true">
            {xpBarTotal > 0 && xpSegments
              .filter((seg) => seg.xp > 0)
              .map((seg) => (
                <span
                  key={seg.key}
                  style={{ width: `${(seg.xp / xpBarTotal) * 100}%`, background: seg.color }}
                  title={`${seg.label}: ${seg.xp} XP`}
                />
              ))}
          </div>
        </div>

        <div className="lb-modal-badges">
          <h3>Badges <span>{earned.length}/{totalBadges}</span></h3>
          {earned.length ? (
            <ul>
              {earned.map((badge) => (
                <li key={badge.id} title={badge.how} className={pinned.has(badge.id) ? 'is-pinned' : ''}>
                  <span aria-hidden="true">{badge.emoji}</span> {badge.name}
                  {pinned.has(badge.id) && <i className="bi bi-pin-angle-fill" aria-label="Pinned" />}
                </li>
              ))}
            </ul>
          ) : (
            <p>No badges yet. Fix a daily bug to earn the first one!</p>
          )}
        </div>
      </div>
    </div>
  );
}

// Styled replacement for <select>: button + listbox, keyboard accessible.
function YearDropdown({ value, onChange }) {
  const options = [{ value: '', label: 'All years' }, ...YEARS.map((y) => ({ value: y, label: y }))];
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef(null);
  const selected = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => !wrapRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const openMenu = () => {
    setActive(Math.max(0, options.indexOf(selected)));
    setOpen(true);
  };

  const choose = (option) => {
    onChange(option.value);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      openMenu();
      return;
    }
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i - 1 + options.length) % options.length);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div className={`lb-dropdown ${open ? 'is-open' : ''}`} ref={wrapRef}>
      <button
        type="button"
        className="lb-dropdown-toggle"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Filter by year: ${selected.label}`}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
      >
        <i className="bi bi-mortarboard" aria-hidden="true" />
        {selected.label}
        <i className="bi bi-chevron-down lb-dropdown-chevron" aria-hidden="true" />
      </button>

      {open && (
        <ul className="lb-dropdown-menu" role="listbox" aria-label="Year of study">
          {options.map((option, i) => (
            <li
              key={option.label}
              role="option"
              aria-selected={option.value === value}
              className={`lb-dropdown-option ${i === active ? 'is-active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(option)}
            >
              {option.label}
              {option.value === value && <i className="bi bi-check2" aria-hidden="true" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Rules({ catalog }) {
  return (
    <section className="lb-rules-guide" aria-labelledby="lb-rules-title">
      <h2 id="lb-rules-title">
        <i className="bi bi-journal-text" aria-hidden="true" /> How the leaderboard works
      </h2>

      <details open>
        <summary><span>1</span> How to get on the board</summary>
        <ul>
          <li>Create an account and sign in. Admin accounts aren&apos;t ranked.</li>
          <li>
            Fix the <Link to="/playground#debugging-arena">daily bug</Link> or solve a{' '}
            <Link to="/playground">coding challenge</Link>. As soon as you have any XP or a streak,
            you appear on the board.
          </li>
          <li>The board shows the top 100 players. Your own rank is always shown in the &quot;Your rank&quot; card.</li>
        </ul>
      </details>

      <details>
        <summary><span>2</span> How XP is calculated</summary>
        <p>
          <strong>Total XP = Daily bug XP + Coding challenge XP + Reverse Coding points + Aptitude XP
          + Project XP + Treasure hunt XP + GitHub XP</strong>
        </p>
        <h4>Daily XP limit</h4>
        <p>
          The first <strong>{DAILY_LIMIT} XP</strong> you earn each day count in full, from all sections together. After
          that, extra XP counts for less and less, so one day never counts for more than <strong>{DAILY_MOST} XP</strong>.
          It starts again at midnight India time. Projects count on the day you submitted them, once they&apos;re approved. This keeps the board fair: steady practice beats one huge day.
        </p>
        <table className="lb-table">
          <thead>
            <tr><th>XP earned in a day</th><th>XP that counts</th></tr>
          </thead>
          <tbody>
            {DAY_EXAMPLES.map(([earned, counts]) => (
              <tr key={earned}><td>{earned.toLocaleString('en-IN')}</td><td>{counts}</td></tr>
            ))}
          </tbody>
        </table>
        <p>GitHub XP isn&apos;t limited and doesn&apos;t use up your {DAILY_LIMIT}.</p>
        <h4>GitHub contributions (2× XP)</h4>
        <p>
          Every pull request merged into the <Link to="/leaderboard#open-source">CodeSphere repository</Link> earns
          <strong> 60 XP</strong>, double the biggest reward for solving a problem (a Hard bug gives 30). Connect
          GitHub or add your GitHub URL on your profile so your pull requests are linked to you.
        </p>
        <h4>Daily bug</h4>
        <p>
          A <strong>correct</strong> fix earns XP for the bug&apos;s difficulty <strong>plus a streak bonus</strong> of
          +{STREAK_BONUS_PER_DAY} XP for each day of your streak (counting today), up to +{STREAK_BONUS_CAP} XP.
          A wrong answer earns 0 XP.
        </p>
        <table className="lb-table">
          <thead>
            <tr><th>Difficulty</th><th>Base XP</th><th>Day 1 of streak</th><th>Day 10+ of streak</th></tr>
          </thead>
          <tbody>
            {BUG_XP.map(([level, xp]) => (
              <tr key={level}>
                <td>{level}</td>
                <td>{xp}</td>
                <td>{xp + STREAK_BONUS_PER_DAY}</td>
                <td>{xp + STREAK_BONUS_CAP}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="lb-example">
          Example: on day 4 of your streak you fix a Medium bug → 20 + (4 × {STREAK_BONUS_PER_DAY}) = <strong>28 XP</strong>.
        </p>
        <h4>Reverse Coding</h4>
        <p>
          Solving a <Link to="/reverse-coding">Reverse Coding</Link> challenge earns its points (10–30). Passing only some
          hidden tests earns up to half. Only your best score for each challenge counts, and hints never cost points.
        </p>
        <h4>Coding challenges</h4>
        <p>
          Each challenge gives its XP once: Beginner 10, Easy 20, Medium 30, Hard 50 (170 XP for all 8).
          Solving the same challenge again doesn&apos;t add more.
        </p>
      </details>

      <details>
        <summary><span>3</span> Half-year race &amp; rewards</summary>
        <ul>
          <li>Two races every year: <strong>January – June</strong> and <strong>July – December</strong> (India time). The first starts on 1 January 2027.</li>
          <li>Each race ranks only the XP you earn during those six months, from every section, including 60 XP per merged GitHub pull request. The daily XP limit applies.</li>
          <li>The <strong>top 3</strong> of each half win a <strong>certificate, a badge and exciting prizes</strong>. Rewards go by performance.</li>
          <li>Winners are locked in when the half ends; players with equal XP share a rank.</li>
        </ul>
      </details>

      <details>
        <summary><span>4</span> How streaks work</summary>
        <ul>
          <li>Your streak is the number of <strong>days in a row</strong> you fixed the daily bug <strong>correctly</strong>.</li>
          <li>You get one new bug each day and <strong>one attempt</strong>. A wrong answer doesn&apos;t add to your streak.</li>
          <li>If a whole day passes without a correct fix, your streak goes back to <strong>0</strong>.</li>
          <li>Days change at <strong>midnight India time (IST)</strong>.</li>
          <li>Your <strong>best streak</strong> is the longest streak you&apos;ve ever had. It never goes down.</li>
        </ul>
      </details>

      <details>
        <summary><span>5</span> How your rank is decided</summary>
        <ul>
          <li><strong>Top XP:</strong> most XP first. Equal XP → longer current streak first.</li>
          <li><strong>Longest streak:</strong> longest current streak first. Equal streak → higher best streak, then more XP.</li>
          <li>Players with the same main score <strong>share a rank</strong> (for example 1, 1, 3).</li>
          <li>The <strong>year filter</strong> ranks you only against students in that year.</li>
          <li>Ranks are recalculated every time the leaderboard loads, so new XP shows up right away.</li>
        </ul>
      </details>

      <details>
        <summary><span>6</span> Badges &amp; levels</summary>
        <p>
          Badges are saved the moment you earn them and are <strong>never taken away</strong>,
          even if a streak ends. Pin up to 3 on your profile to show them here.
        </p>
        <h4>Developer levels (by total XP)</h4>
        <ul className="lb-level-list">
          {(catalog?.levels || []).map((level) => (
            <li key={level.name}>
              <span aria-hidden="true">{level.emoji}</span> <strong>{level.name}</strong> {level.minXp}+ XP
            </li>
          ))}
        </ul>
        {(catalog?.groups || []).map((group) => (
          <div key={group.id}>
            <h4><i className={`bi ${group.icon}`} aria-hidden="true" /> {group.label}</h4>
            <ul className="lb-badge-list">
              {catalog.badges.filter((b) => b.group === group.id).map((badge) => (
                <li key={badge.id}>
                  <span aria-hidden="true">{badge.emoji}</span>
                  <strong>{badge.name}</strong> {badge.how}
                  {badge.type === 'coming-soon' && <em> (coming soon)</em>}
                  {badge.type === 'self' && <em> (self-reported)</em>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </details>

      <details>
        <summary><span>7</span> Fair play &amp; privacy</summary>
        <ul>
          <li>Daily bug answers are checked on the server. The answer is never sent to your browser before you submit.</li>
          <li>Coding challenges are currently marked done by you, on trust. Only mark a challenge done when your code really works.</li>
          <li>Admins may remove points or players who cheat.</li>
          <li>Visitors who aren&apos;t signed in see short names (like &quot;Asha R.&quot;). Emails are never shown.</li>
        </ul>
      </details>
    </section>
  );
}

const BOARD_FROM_HASH = { '#students': 'students', '#open-source': 'opensource', '#race': 'race' };
const HASH_FOR_BOARD = { students: '#students', opensource: '#open-source', race: '#race' };
const COMPACT_ROWS = 10;

const Leaderboard = () => {
  const [sort, setSort] = useState('xp');
  const [year, setYear] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);
  const [catalog, setCatalog] = useState(null);

  useEffect(() => {
    let cancelled = false;
    loadBadgeCatalog()
      .then((result) => !cancelled && setCatalog(result))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  // Which board: both side by side (default), students only, or open
  // source only. /leaderboard#students and #open-source open one directly.
  const [board, setBoard] = useState(() => BOARD_FROM_HASH[window.location.hash] || 'both');

  const switchBoard = (next) => {
    setBoard(next);
    window.history.replaceState(null, '', HASH_FOR_BOARD[next] || window.location.pathname);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const closeProfile = useCallback(() => setProfile(null), []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ sort, ...(year ? { year } : {}) });
    apiRequest(`/leaderboard?${params}`)
      .then((result) => {
        if (cancelled) return;
        setError('');
        setData(result);
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [sort, year]);

  const loading = !data && !error;
  const rows = data?.rows || [];
  const podium = rows.filter((row) => row.rank <= 3).slice(0, 3);
  const rest = rows.slice(podium.length);

  // How XP works: shown below the boards so the rankings come first.
  const howToEarn = (
    <section className="lb-how" aria-labelledby="lb-how-title">
      <h2 id="lb-how-title"><i className="bi bi-lightning-charge-fill" aria-hidden="true" /> How to climb the board</h2>
      <p className="lb-subtitle">Fix the daily bug, solve coding challenges, keep your streak alive. Every day counts.</p>
      <ul className="lb-rules">
        <li><i className="bi bi-bug-fill" aria-hidden="true" /><span><strong>Daily bug</strong> +10–30 XP, plus a streak bonus</span></li>
        <li><i className="bi bi-code-square" aria-hidden="true" /><span><strong>Coding challenges</strong> +10–50 XP each</span></li>
        <li><i className="bi bi-arrow-repeat" aria-hidden="true" /><span><strong>Reverse Coding</strong> points (best score counts)</span></li>
        <li><i className="bi bi-speedometer2" aria-hidden="true" /><span><strong>First {DAILY_LIMIT} XP a day</strong> count in full, extra XP counts for less</span></li>
        <li><i className="bi bi-fire" aria-hidden="true" /><span><strong>Streak</strong> = days in a row you fixed the daily bug</span></li>
        <li className="lb-rule-2x"><i className="bi bi-github" aria-hidden="true" /><span><strong>GitHub = 2× XP</strong> +60 XP for every merged pull request</span></li>
        <li className="lb-rule-2x"><i className="bi bi-trophy-fill" aria-hidden="true" /><span><strong>Half-year race</strong> top 3 win a certificate, badge &amp; prizes</span></li>
      </ul>
      {board === 'students' ? (
        <a href="#rules" className="lb-rules-link"><i className="bi bi-info-circle" aria-hidden="true" /> Read all the rules</a>
      ) : (
        <button
          type="button"
          className="lb-rules-link"
          onClick={() => {
            switchBoard('students');
            setTimeout(() => document.getElementById('rules')?.scrollIntoView({ behavior: 'smooth' }), 450);
          }}
        >
          <i className="bi bi-info-circle" aria-hidden="true" /> Read all the rules
        </button>
      )}
    </section>
  );

  return (
    <>
      <Navbar />

      <main className="lb-page">
        <div className="container">
          <header className="lb-hero">
            <span className="section-eyebrow">
              <span className="section-eyebrow-line" />
              HALL OF FAME
            </span>
            <h1 className="lb-title">
              The <span className="gold-text">Leaderboard.</span>
            </h1>

            <div className="lb-board-switch" role="tablist" aria-label="Choose a leaderboard">
              <button
                type="button"
                role="tab"
                aria-selected={board === 'both'}
                className={board === 'both' ? 'active' : ''}
                onClick={() => switchBoard('both')}
              >
                <i className="bi bi-layout-split" aria-hidden="true" /> Both
                <small>Side by side</small>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={board === 'students'}
                className={board === 'students' ? 'active' : ''}
                onClick={() => switchBoard('students')}
              >
                <i className="bi bi-mortarboard-fill" aria-hidden="true" /> Students
                <small>XP &amp; streaks</small>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={board === 'opensource'}
                className={board === 'opensource' ? 'active' : ''}
                onClick={() => switchBoard('opensource')}
              >
                <i className="bi bi-github" aria-hidden="true" /> Open Source
                <small>GitHub contributors</small>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={board === 'race'}
                className={board === 'race' ? 'active' : ''}
                onClick={() => switchBoard('race')}
              >
                <i className="bi bi-trophy-fill" aria-hidden="true" /> Half-year race
                <small>Top 3 win prizes</small>
              </button>
            </div>

            <SeasonBanner onOpenRace={board === 'race' ? null : () => switchBoard('race')} />

          </header>

          {/* GitHub XP has no daily limit. */}
          {data?.signedIn && board !== 'opensource' && <TodayXp className="on-leaderboard" />}

          {board === 'opensource' && <OpenSourceContributors />}

          {board === 'race' && (
            <>
              <SeasonBoard />
              {howToEarn}
            </>
          )}

          {board === 'both' && (
            <>
              <div className="lb-split">
                <section className="lb-panel" aria-labelledby="lb-panel-students">
                  <div className="lb-panel-head">
                    <h2 id="lb-panel-students">
                      <i className="bi bi-mortarboard-fill" aria-hidden="true" /> Students
                    </h2>
                    <span>XP &amp; daily-bug streaks</span>
                  </div>

                  <div className="lb-panel-controls">
                    <div className="lb-tabs lb-tabs-sm" role="tablist" aria-label="Rank students by">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={sort === 'xp'}
                        className={sort === 'xp' ? 'active' : ''}
                        onClick={() => setSort('xp')}
                      >
                        <i className="bi bi-trophy-fill" aria-hidden="true" /> Top XP
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={sort === 'streak'}
                        className={sort === 'streak' ? 'active' : ''}
                        onClick={() => setSort('streak')}
                      >
                        <i className="bi bi-fire" aria-hidden="true" /> Streak
                      </button>
                    </div>
                    <YearDropdown value={year} onChange={setYear} />
                  </div>

                  {data?.me && (
                    <button type="button" className="lb-panel-me" onClick={() => setProfile(data.me)}>
                      <span>Your rank</span>
                      <strong>#{data.me.rank}</strong>
                      <span>{data.me.xp} XP · {data.me.streak} 🔥</span>
                      <i className="bi bi-chevron-right" aria-hidden="true" />
                    </button>
                  )}

                  {error && <p className="lb-panel-empty" role="alert">{error}</p>}

                  {loading && (
                    <div className="lb-list" aria-busy="true">
                      {Array.from({ length: 4 }, (_, i) => (
                        <div key={i} className="lb-row lb-skeleton" />
                      ))}
                    </div>
                  )}

                  {data && rows.length === 0 && (
                    <div className="lb-panel-empty">
                      <span aria-hidden="true">🏁</span>
                      <p>No students ranked yet. Fix today&apos;s bug to be first!</p>
                      <Link to="/playground#debugging-arena" className="btn btn-gold">Today&apos;s bug</Link>
                    </div>
                  )}

                  {rows.length > 0 && (
                    <ol className="lb-list lb-list-compact">
                      {rows.slice(0, COMPACT_ROWS).map((row, i) => (
                        <li key={`${i}-${row.name}`}>
                          <button
                            type="button"
                            className={`lb-row ${row.isMe ? 'is-me' : ''}`}
                            onClick={() => setProfile(row)}
                            aria-label={`View ${row.name}'s profile, rank ${row.rank}`}
                          >
                            <span className="lb-rank">{MEDALS[row.rank] || `#${row.rank}`}</span>
                            <Avatar row={row} />
                            <span className="lb-who">
                              <strong>
                                {row.name}
                                {row.isMe && <span className="lb-you">You</span>}
                                <Showcase row={row} catalog={catalog} />
                              </strong>
                              <span>{row.level?.emoji} {row.level?.name} · {row.year}</span>
                            </span>
                            <span className="lb-metric">
                              <Metric sort={sort} row={row} />
                            </span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}

                  <button type="button" className="lb-panel-more" onClick={() => switchBoard('students')}>
                    View full student board
                    {data?.totalPlayers > COMPACT_ROWS && ` (${data.totalPlayers} players)`}
                    <i className="bi bi-arrow-right" aria-hidden="true" />
                  </button>
                </section>

                <section className="lb-panel" aria-label="Open-source contributors">
                  <OpenSourceContributors compact />
                  <button type="button" className="lb-panel-more" onClick={() => switchBoard('opensource')}>
                    View full open-source board <i className="bi bi-arrow-right" aria-hidden="true" />
                  </button>
                </section>
              </div>

              <div id="rules">
                <Rules catalog={catalog} />
              </div>
            </>
          )}

          {board === 'both' && howToEarn}

          {board === 'students' && (
          <>
          {data && <Spotlight spotlight={data.spotlight} onOpen={setProfile} />}

          {/* Controls */}
          <div className="lb-controls">
            <div className="lb-tabs" role="tablist" aria-label="Rank by">
              <button
                type="button"
                role="tab"
                aria-selected={sort === 'xp'}
                className={sort === 'xp' ? 'active' : ''}
                onClick={() => setSort('xp')}
              >
                <i className="bi bi-trophy-fill" aria-hidden="true" /> Top XP
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sort === 'streak'}
                className={sort === 'streak' ? 'active' : ''}
                onClick={() => setSort('streak')}
              >
                <i className="bi bi-fire" aria-hidden="true" /> Longest streak
              </button>
            </div>

            <YearDropdown value={year} onChange={setYear} />
          </div>

          {/* Your rank */}
          {data && (
            <div className="lb-me">
              {!data.signedIn ? (
                <>
                  <p>
                    <strong>Want to see your name here?</strong> Sign in, fix today&apos;s bug and start climbing.
                  </p>
                  <Link to="/login" className="btn btn-gold">Sign in</Link>
                </>
              ) : data.me ? (
                <>
                  <button type="button" className="lb-me-rank" onClick={() => setProfile(data.me)}>
                    <span>Your rank</span>
                    <strong>#{data.me.rank}</strong>
                    <small>of {data.totalPlayers} · view profile</small>
                  </button>
                  <div className="lb-me-stats">
                    <div><strong>{data.me.xp}</strong><span>XP</span></div>
                    <div><strong>{data.me.streak} 🔥</strong><span>streak</span></div>
                    <div><strong>{data.me.bestStreak}</strong><span>best streak</span></div>
                    <div><strong>{data.me.bugsFixed}</strong><span>bugs fixed</span></div>
                    <div><strong>{data.me.challengesSolved}</strong><span>challenges</span></div>
                  </div>
                  <Link to="/playground#debugging-arena" className="lb-me-cta">
                    Today&apos;s bug <i className="bi bi-arrow-right" aria-hidden="true" />
                  </Link>
                </>
              ) : data.onTeam ? (
                <p>
                  <strong>You&apos;re on the CodeSphere team.</strong> Team members aren&apos;t ranked, so the board stays for students. You still earn XP and badges.
                </p>
              ) : (
                <>
                  <p>
                    <strong>You&apos;re not on the board yet.</strong> Fix today&apos;s bug or solve a challenge to get ranked.
                  </p>
                  <Link to="/playground#debugging-arena" className="btn btn-gold">Start now</Link>
                </>
              )}
            </div>
          )}

          {error && (
            <div className="lb-empty" role="alert">
              <p>{error}</p>
            </div>
          )}

          {loading && (
            <div className="lb-list" aria-busy="true">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="lb-row lb-skeleton" />
              ))}
            </div>
          )}

          {data && rows.length === 0 && (
            <div className="lb-empty">
              <div className="lb-empty-emoji" aria-hidden="true">🏁</div>
              <h2>The race hasn&apos;t started yet</h2>
              <p>Be the first on the board: fix today&apos;s bug in the Playground.</p>
              <Link to="/playground#debugging-arena" className="btn btn-gold">Go to the Debugging Arena</Link>
            </div>
          )}

          {podium.length > 0 && <Podium rows={podium} sort={sort} onOpen={setProfile} catalog={catalog} />}

          {rest.length > 0 && (
            <ol className="lb-list">
              {rest.map((row, i) => (
                <li key={`${i}-${row.name}`}>
                  <button
                    type="button"
                    className={`lb-row ${row.isMe ? 'is-me' : ''}`}
                    onClick={() => setProfile(row)}
                    aria-label={`View ${row.name}'s profile, rank ${row.rank}`}
                  >
                    <span className="lb-rank">#{row.rank}</span>
                    <Avatar row={row} />
                    <span className="lb-who">
                      <strong>
                        {row.name}
                        {row.isMe && <span className="lb-you">You</span>}
                        <Showcase row={row} catalog={catalog} />
                      </strong>
                      <span>{row.level?.emoji} {row.level?.name} · {row.year}</span>
                    </span>
                    <span className="lb-detail">
                      <span title="Bugs fixed"><i className="bi bi-bug" aria-hidden="true" /> {row.bugsFixed}</span>
                      <span title="Challenges solved"><i className="bi bi-code-square" aria-hidden="true" /> {row.challengesSolved}</span>
                      <span title="Badges earned">🏅 {row.badgeCount || 0}</span>
                    </span>
                    <span className="lb-metric">
                      <Metric sort={sort} row={row} />
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}

          {data && data.totalPlayers > rows.length && (
            <p className="lb-footnote">Showing the top {rows.length} of {data.totalPlayers} players.</p>
          )}

          {howToEarn}

          <div id="rules">
            <Rules catalog={catalog} />
          </div>
          </>
          )}
        </div>
      </main>

      {profile && <ProfileModal row={profile} onClose={closeProfile} catalog={catalog} />}

      <Footer />
    </>
  );
};

export default Leaderboard;
