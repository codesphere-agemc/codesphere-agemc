import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import WinterHero from './WinterHero';
import SnowLedge from './SnowLedge';
import { SantaSleigh } from './Festive';
import '../css/Hero.css';
import '../css/HeroHub.css';

const WHATSAPP_COMMUNITY = 'https://chat.whatsapp.com/FDGLH2yMpFuDJJBx448afz';

// Each fetch fails on its own, so one dead endpoint never blanks the hero.
const load = (endpoint) => apiRequest(endpoint).catch(() => null);

const fmt = (n) => (n == null ? '' : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n));

function countdown(date) {
  const ms = new Date(date).getTime() - Date.now();
  if (ms <= 0) return 'Live now';
  const days = Math.floor(ms / 86400000);
  if (days >= 1) return `in ${days} day${days > 1 ? 's' : ''}`;
  const hours = Math.floor(ms / 3600000);
  return hours >= 1 ? `in ${hours}h` : 'starting soon';
}

function IntentCards({ stats }) {
  const cards = [
    {
      key: 'solve', icon: 'bi-lightning-charge-fill', title: 'Solve',
      text: 'Aptitude, reverse coding and a daily bug hunt.',
      stat: stats ? `${fmt(stats.challenges)} puzzles · ${fmt(stats.bugsSolved)} bugs fixed` : null,
      to: '/aptitude', cta: 'Start solving',
      links: [{ to: '/reverse-coding', label: 'Reverse coding' }, { to: '/playground#debugging-arena', label: 'Debug' }],
    },
    {
      key: 'build', icon: 'bi-rocket-takeoff-fill', title: 'Build',
      text: 'Guided projects and graded build challenges.',
      stat: stats ? `${fmt(stats.guidedProjects)} guided · ${fmt(stats.projects)} shipped` : null,
      to: '/projects?tab=guided', cta: 'Guided projects',
      links: [{ to: '/projects?tab=challenges', label: 'Challenges' }, { to: '/playground', label: 'Playground' }],
    },
    {
      key: 'learn', icon: 'bi-journal-bookmark-fill', title: 'Learn',
      text: 'Notes, study guides and curated materials.',
      stat: stats ? `${fmt(stats.guides)} guides` : null,
      to: '/materials', cta: 'Open materials',
      links: [{ to: '/forum', label: 'Ask the forum' }],
    },
  ];
  return (
    <div className="hx-cards" role="list">
      {cards.map((c) => (
        <article key={c.key} className={`hx-card hx-card-${c.key}`} role="listitem">
          <h2><i className={`bi ${c.icon}`} aria-hidden="true" /> {c.title}</h2>
          <p>{c.text}</p>
          {c.stat !== null && <span className="hx-card-stat">{c.stat}</span>}
          <Link to={c.to} className="hx-card-cta">
            {c.cta} <i className="bi bi-arrow-right" aria-hidden="true" />
          </Link>
          <div className="hx-card-links">
            {c.links.map((l) => <Link key={l.to} to={l.to}>{l.label}</Link>)}
          </div>
        </article>
      ))}
    </div>
  );
}

function ProgressChip({ me, daily }) {
  const streak = Math.max(me?.streak || 0, daily?.streak || 0);
  return (
    <div className="hx-progress">
      <span className="hx-progress-item"><span aria-hidden="true">🔥</span> <strong>{streak}</strong> day streak</span>
      {me && (
        <>
          <span className="hx-progress-item">
            <span aria-hidden="true">⚡</span> <strong>{fmt(me.xp)}</strong> XP this week
          </span>
          <Link to="/leaderboard" className="hx-progress-item">Weekly rank <strong>#{me.rank}</strong></Link>
        </>
      )}
    </div>
  );
}

const TODAY_LOOK = {
  event: { icon: '📅', tone: 'orange', go: 'Join' },
  aptitude: { icon: '📝', tone: 'blue', go: 'Start' },
  hackathon: { icon: '🚀', tone: 'red', go: 'Open' },
};

function TodayPanel({ daily, nextEvent, today, loggedIn }) {
  const dailyLabel = !daily
    ? 'Loading…'
    : !daily.available
      ? 'Coming soon'
      : daily.state === 'done'
        ? `Done · ${daily.result?.correct ?? 0}/${daily.result?.total ?? daily.count}`
        : `${daily.count} questions · up to ${daily.xpMax} XP`;

  return (
    <section className="hx-panel hx-today" aria-labelledby="hx-today-title">
      <SnowLedge />
      <header className="hx-panel-head">
        <h2 id="hx-today-title"><span className="hx-live" /> Today on CodeSphere</h2>
      </header>
      <ul className="hx-today-list">
        {today.slice(0, 3).map((item) => {
          const look = TODAY_LOOK[item.type] || TODAY_LOOK.event;
          return (
            <li key={`${item.type}-${item.to}-${item.title}`}>
              <Link to={item.to} className="hx-today-item">
                <span className={`hx-today-icon hx-tone-${look.tone}`} aria-hidden="true">{look.icon}</span>
                <span className="hx-today-text"><strong>{item.title}</strong><small>{item.label}</small></span>
                <span className="hx-today-go">{look.go} <i className="bi bi-arrow-right" aria-hidden="true" /></span>
              </Link>
            </li>
          );
        })}
        <li>
          <Link to="/playground#debugging-arena" className="hx-today-item">
            <span className="hx-today-icon hx-tone-red" aria-hidden="true">🐞</span>
            <span className="hx-today-text"><strong>Today's bug</strong><small>Find it, fix it, keep your streak</small></span>
            <span className="hx-today-go">Fix <i className="bi bi-arrow-right" aria-hidden="true" /></span>
          </Link>
        </li>
        <li>
          <Link to="/aptitude/daily" className="hx-today-item">
            <span className="hx-today-icon hx-tone-blue" aria-hidden="true">🧮</span>
            <span className="hx-today-text"><strong>Daily aptitude</strong><small>{dailyLabel}</small></span>
            <span className="hx-today-go">{daily?.state === 'done' ? 'Review' : 'Play'} <i className="bi bi-arrow-right" aria-hidden="true" /></span>
          </Link>
        </li>
        {!today.some((item) => item.type === 'event') && (
        <li>
          {nextEvent ? (
            <Link to={`/events/${nextEvent.slug}`} className="hx-today-item">
              <span className="hx-today-icon hx-tone-orange" aria-hidden="true">📅</span>
              <span className="hx-today-text"><strong>{nextEvent.title}</strong><small>Next event · {countdown(nextEvent.date)}</small></span>
              <span className="hx-today-go">Join <i className="bi bi-arrow-right" aria-hidden="true" /></span>
            </Link>
          ) : (
            <a href="#events" className="hx-today-item">
              <span className="hx-today-icon hx-tone-orange" aria-hidden="true">📅</span>
              <span className="hx-today-text"><strong>Events</strong><small>Workshops, contests and meetups</small></span>
              <span className="hx-today-go">See <i className="bi bi-arrow-right" aria-hidden="true" /></span>
            </a>
          )}
        </li>
        )}
      </ul>
      {!loggedIn && (
        <Link to="/login" className="hx-panel-foot">Sign in to save streaks and earn XP <i className="bi bi-arrow-right" aria-hidden="true" /></Link>
      )}
    </section>
  );
}

function MiniLeaderboard({ board, loading }) {
  const rows = board?.rows?.slice(0, 3) || [];
  const me = board?.me;
  const tenth = board?.rows?.[9];
  const gap = me && tenth && me.rank > 10 ? tenth.xp - me.xp : null;
  const medals = ['🥇', '🥈', '🥉'];

  return (
    <section className="hx-panel hx-board" aria-labelledby="hx-board-title">
      <header className="hx-panel-head">
        <h2 id="hx-board-title"><i className="bi bi-trophy-fill" aria-hidden="true" /> This week</h2>
        <span className="hx-panel-note">Last 7 days</span>
      </header>
      {loading ? (
        <ol className="hx-board-list" aria-busy="true">
          {[0, 1, 2].map((i) => <li key={i} className="hx-skeleton" />)}
        </ol>
      ) : rows.length ? (
        <ol className="hx-board-list">
          {rows.map((r, i) => (
            <li key={r.username || r.name} className={r.isMe ? 'is-me' : ''}>
              <span className="hx-board-medal" aria-label={`Rank ${i + 1}`}>{medals[i]}</span>
              {r.avatar
                ? <img src={r.avatar} alt="" className="hx-board-avatar" loading="lazy" />
                : <span className="hx-board-avatar" aria-hidden="true">{r.initials}</span>}
              <span className="hx-board-name">{r.name}</span>
              <span className="hx-board-xp">{fmt(r.xp)} XP</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="hx-board-empty">No XP earned this week yet. Solve today's bug to top the board!</p>
      )}
      {me && me.rank > 3 && (
        <p className="hx-board-me">
          You're <strong>#{me.rank}</strong>
          {gap != null && gap > 0 ? <> · {fmt(gap)} XP to the top 10</> : null}
        </p>
      )}
      <div className="hx-board-tabs">
        <Link to="/leaderboard">Overall leaderboard <i className="bi bi-arrow-right" aria-hidden="true" /></Link>
      </div>
    </section>
  );
}

const Hero = () => {
  const { user } = useAuth();
  const { christmas: winter, festive, snowfall } = useTheme();
  const [stats, setStats] = useState(null);
  const [daily, setDaily] = useState(null);
  const [nextEvent, setNextEvent] = useState(null);
  const [today, setToday] = useState([]);
  // undefined = still loading, null = failed.
  const [board, setBoard] = useState(undefined);

  useEffect(() => {
    let alive = true;
    load('/today').then((d) => alive && d?.items && setToday(d.items));
    load('/stats/landing').then((d) => alive && d?.stats && setStats(d.stats));
    load('/events').then((d) => {
      if (!alive || !d?.events) return;
      const now = Date.now();
      setNextEvent(d.events.find((e) => new Date(e.endDate || e.date).getTime() >= now) || null);
    });
    return () => { alive = false; };
  }, []);

  // These two change with who is signed in.
  useEffect(() => {
    let alive = true;
    load('/aptitude/daily').then((d) => alive && setDaily(d));
    load('/leaderboard/weekly').then((d) => alive && setBoard(d));
    return () => { alive = false; };
  }, [user?._id, user?.id]);

  const firstName = user?.name?.split(/\s+/)[0];

  return (
    // The Winter version puts the hero at dusk, so the fixed navbar switches to light text over it.
    <section className={`hero-section hx ${festive ? 'is-festive' : ''}`} id="home" data-nav-tone={snowfall ? 'dark' : undefined}>
      {winter && <WinterHero />}
      {festive && <SantaSleigh />}
      <div className="container hx-grid">
        <div className="hx-main">
          <div className="hero-eyebrow">
            <span>{snowfall ? 'The Engineers\u2019 Logic Club' : "THE ENGINEERS' LOGIC CLUB"}</span>
            <i className="bi bi-patch-check-fill verify" style={{ fontSize: '1rem' }} />
          </div>

          <h1 className="hero-title hx-title">
            {firstName ? <>Welcome back, <span className="hero-title-highlight">{firstName}.</span></> : (
              <>Learn. Solve. <span className="hero-title-highlight">Build.</span></>
            )}
          </h1>
          <p className="hx-sub">
            {firstName
              ? 'Pick up where you left off. One bug, one question, one commit a day.'
              : 'Practice problems, real projects and study material, all in one place.'}
          </p>

          {user && <ProgressChip me={board?.me} daily={daily} />}

          <IntentCards stats={stats} />

          <a className="hx-whatsapp" href={WHATSAPP_COMMUNITY} target="_blank" rel="noopener noreferrer">
            <i className="bi bi-whatsapp" aria-hidden="true" /> Join our WhatsApp community
            <i className="bi bi-arrow-up-right" aria-hidden="true" />
          </a>
        </div>

        <div className="hx-side">
          <TodayPanel daily={daily} nextEvent={nextEvent} today={today} loggedIn={Boolean(user)} />
          <MiniLeaderboard board={board} loading={board === undefined} />
        </div>
      </div>
    </section>
  );
};

export default Hero;
