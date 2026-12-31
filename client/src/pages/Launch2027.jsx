import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { getCalendarUrl } from '../lib/calendar';
import { getHunt } from '../lib/hunt';
import { siteOrigin } from '../lib/platform';
import { isAdminUser } from '../lib/roles';
import { useSeo } from '../lib/seo';
import { lowPower, reducedMotion } from '../lib/theme';
import { createSky } from '../launch/sky';
import { LaunchSound } from '../launch/sound';
import {
  CLOSING_S, FINAL_S, REPLAY_S, SHOW_S, clockParts, linesAt, missedMidnight, openingShow, phaseAt,
} from '../launch/timeline';
import { useLaunch } from '../launch/useLaunch';
import '../css/Launch2027.css';

const COOLDOWN_MS = 2600;
const DOCK_AFTER_S = 6; // the opening gets the screen to itself first
const HINT_AFTER_S = 7; // when the first commit of 2027 goes missing (see /hunt)
const STYLES = [
  { id: 'peony', label: 'Classic', icon: 'bi-stars' },
  { id: 'ring', label: 'Ring', icon: 'bi-record-circle' },
  { id: 'willow', label: 'Golden', icon: 'bi-tree' },
  { id: 'code', label: 'Code', icon: 'bi-braces' },
];
// Someone who turned the sound off keeps it off on their next visit.
const SOUND_KEY = 'codesphere_launch_sound';
const soundOff = (value) => {
  try {
    if (value !== undefined) localStorage.setItem(SOUND_KEY, value ? 'off' : 'on');
    return localStorage.getItem(SOUND_KEY) === 'off';
  } catch {
    return Boolean(value);
  }
};
const MARKS = { cmd: '$', ok: 'ok', info: 'info', warn: 'warn' };

const newId = () => Math.random().toString(36).slice(2, 12);
// As displayName in server/utils/launch.js: "Md" and "S." keep the next word.
const firstName = (user) => {
  const words = String(user?.name || '').trim().split(/\s+/);
  const short = words[0].replace(/\./g, '').length <= 2 && words[1];
  return (short ? `${words[0]} ${words[1]}` : words[0]).slice(0, 18) || 'You';
};

// Each letter on screen, so the terminal can shatter from where it stands.
function lettersOf(root) {
  const letters = [];
  if (!root) return letters;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode() && letters.length < 520) {
    const node = walker.currentNode;
    const style = getComputedStyle(node.parentElement);
    const size = parseFloat(style.fontSize);
    for (let i = 0; i < node.length && letters.length < 520; i += 1) {
      const ch = node.data[i];
      if (ch.trim()) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getBoundingClientRect();
        letters.push({ ch, x: box.left + box.width / 2, y: box.top + box.height / 2, size, color: style.color });
      }
    }
  }
  return letters;
}

function Countdown({ left }) {
  const { days, hours, minutes, seconds } = clockParts(left);
  const parts = [
    ...(days > 0 ? [[days, days === 1 ? 'day' : 'days']] : []),
    ...(days > 0 || Number(hours) > 0 ? [[hours, 'hours']] : []),
    [minutes, 'min'], [seconds, 'sec'],
  ];
  return (
    <div className={`ln-clock parts-${parts.length}`} role="timer" aria-label={`${days ? `${days} days, ` : ''}${Number(hours)} hours, ${Number(minutes)} minutes until midnight`}>
      {parts.map(([value, unit]) => (
        <span key={unit} className="ln-clock-part" aria-hidden="true"><b>{value}</b><small>{unit}</small></span>
      ))}
    </div>
  );
}

function Terminal({ lines, innerRef }) {
  return (
    <div className="ln-term" ref={innerRef}>
      <div className="ln-term-bar"><span>agemc/codesphere</span><span>main → v2027.0</span></div>
      <ol className="ln-term-lines">
        {lines.map((line) => (
          <li key={line.id} className={`ln-line is-${line.kind} ${line.fresh ? 'is-fresh' : ''}`}>
            <span className="ln-mark">{MARKS[line.kind]}</span>
            <span className="ln-text">{line.text}</span>
          </li>
        ))}
      </ol>
      <span className="ln-caret" aria-hidden="true" />
    </div>
  );
}

function Stage({ show, watching, total, setTotal, now, rehearsal, preview, user, token, skyRef }) {
  const still = useMemo(() => reducedMotion(), []);
  const [low] = useState(() => lowPower());
  const [stats, setStats] = useState(null);
  const [style, setStyle] = useState('peony');
  const [loaded, setLoaded] = useState(true); // the next firework is ready
  const [note, setNote] = useState('');
  const [soundOn, setSoundOn] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [nudge, setNudge] = useState(0);

  const skyCanvas = useRef(null);
  const topCanvas = useRef(null);
  const flash = useRef(null);
  const term = useRef(null);
  const sound = useRef(null);
  const soundWanted = useRef(false);
  const seen = useRef(null); // seconds left at the last look
  const showUntil = useRef(0);
  const readyAt = useRef(0);
  const noteTimer = useRef(null);
  // A made-up clock for replays and admin previews: { from: seconds left, start }.
  const pretend = useRef(null);

  const leftNow = useCallback(() => (pretend.current
    ? pretend.current.from - (performance.now() - pretend.current.start) / 1000
    : (show.at - now()) / 1000), [show.at, now]);
  const [left, setLeft] = useState(() => preview || Math.ceil((show.at - now()) / 1000));

  const say = useCallback((text) => {
    setNote(text);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(''), 3500);
  }, []);
  const play = useCallback((fn) => {
    if (soundWanted.current && sound.current && !document.hidden) fn(sound.current);
  }, []);

  useEffect(() => {
    apiRequest('/stats/landing').then((r) => setStats(r.stats)).catch(() => {});
    return () => {
      clearTimeout(noteTimer.current);
      sound.current?.close();
      sound.current = null;
    };
  }, []);

  useEffect(() => {
    const sky = createSky({
      sky: skyCanvas.current,
      top: topCanvas.current,
      still,
      low,
      onLaunch: () => play((s) => s.rise()),
      onBurst: (b) => play((s) => s.boom(b)),
      onFlash: ({ hue, power }) => {
        if (still || low || !flash.current?.animate) return;
        flash.current.style.backgroundColor = `hsl(${hue} 90% 62%)`;
        flash.current.animate([{ opacity: power * 0.55 }, { opacity: 0 }], { duration: 1100, easing: 'ease-out' });
      },
    });
    skyRef.current = sky;
    return () => {
      sky.destroy();
      skyRef.current = null;
    };
  }, [still, low, play, skyRef]);

  // The opening fireworks. `late`: seconds already gone.
  const openShow = useCallback((late, names) => {
    const sky = skyRef.current;
    if (!sky) return;
    showUntil.current = performance.now() + (SHOW_S - late) * 1000;
    let n = 0;
    openingShow().forEach(({ t, text, burst, ...firework }) => {
      if (t < late) return;
      const name = names?.length && !burst && !text ? names[n % names.length] : '';
      if (!burst && !text) n += 1;
      sky.later((t - late) * 1000, () => {
        if (document.hidden) return;
        if (text) sky.write(text);
        else if (burst) sky.burst(firework);
        else sky.launch({ ...firework, name });
      });
    });
  }, [skyRef]);

  // The clock: ten looks a second; React hears about whole seconds only.
  useEffect(() => {
    if (preview && !pretend.current) pretend.current = { from: preview, start: performance.now() };
    const look = () => {
      const exact = leftNow();
      const before = seen.current;
      seen.current = exact;
      const whole = Math.ceil(exact);
      if (before === null) {
        if (exact <= 0 && !missedMidnight(exact)) openShow(-exact);
      } else {
        const wholeBefore = Math.ceil(before);
        if (whole !== wholeBefore && whole > 0 && whole <= FINAL_S) play((s) => s.pulse(whole));
        else if (whole !== wholeBefore && whole > FINAL_S && linesAt(whole, {}).length !== linesAt(wholeBefore, {}).length) play((s) => s.key());
        if (before > 0 && exact <= 0) {
          skyRef.current?.shatter(lettersOf(term.current));
          play((s) => s.midnight());
          openShow(Math.max(0, -exact), pretend.current ? show.names : null);
        }
      }
      // A replay hands back to the present when its show is over.
      if (pretend.current && !preview && exact < -SHOW_S) {
        pretend.current = null;
        seen.current = leftNow();
        setReplaying(false);
      }
      setLeft((current) => (current === whole ? current : whole));
    };
    look();
    const timer = setInterval(look, 100);
    return () => clearInterval(timer);
  }, [leftNow, openShow, play, preview, show.names, skyRef]);

  const phase = phaseAt(left);
  const live = phase === 'live';

  // The first sign of the Lost Commit, if the hunt is on. Asked again a little
  // after midnight, at a different moment on each screen.
  const [hunt, setHunt] = useState(false);
  useEffect(() => {
    if (hunt) return undefined;
    let gone = false;
    const timer = setTimeout(() => {
      getHunt(token).then((r) => { if (!gone) setHunt(Boolean(r.open && !r.ended && !r.finishedAt)); }).catch(() => {});
    }, live ? Math.random() * 6000 : 0);
    return () => { gone = true; clearTimeout(timer); };
  }, [live, token, hunt]);

  // Between other people's fireworks the sky stays gently alive.
  useEffect(() => {
    if (!live) return undefined;
    const timer = setInterval(() => {
      const sky = skyRef.current;
      if (!sky || document.hidden || performance.now() < showUntil.current || sky.busy() > 2) return;
      sky.launch({ style: STYLES[Math.floor(Math.random() * STYLES.length)].id, size: 0.85 });
    }, still ? 5000 : 2800);
    return () => clearInterval(timer);
  }, [live, still, skyRef]);

  // Keep the phone's screen on for the last half hour and the show.
  const awake = phase !== 'waiting';
  useEffect(() => {
    if (!awake || !navigator.wakeLock) return undefined;
    let lock = null;
    let done = false;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then((l) => { if (done) l.release(); else lock = l; }).catch(() => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', ask);
      lock?.release().catch(() => {});
    };
  }, [awake]);

  // Phones stop the sound when another app is opened.
  useEffect(() => {
    const back = () => { if (!document.hidden && soundWanted.current) sound.current?.resume().catch(() => {}); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);

  const startSound = () => {
    try {
      sound.current ??= new LaunchSound();
      sound.current.resume().catch(() => {});
      soundWanted.current = true;
      setSoundOn(true);
      sound.current.key();
    } catch {
      say('This browser can’t play the sounds.');
    }
  };
  const toggleSound = () => {
    soundOff(soundOn);
    if (soundOn) {
      soundWanted.current = false;
      setSoundOn(false);
      return;
    }
    startSound();
    sound.current?.evenOnSilent();
  };
  // Browsers wait for a tap before any sound: the first one anywhere will do.
  const onFirstTap = (e) => {
    if (soundWanted.current) sound.current?.resume().catch(() => {});
    else if (!soundOff() && !e.target.closest('a, .ln-round')) startSound();
  };

  const canLaunch = live && !replaying && -left >= DOCK_AFTER_S && show.fireworks && (preview || now() < show.endsAt);

  const launch = async (x = Math.random()) => {
    if (!canLaunch || performance.now() < readyAt.current) return;
    readyAt.current = performance.now() + COOLDOWN_MS;
    setLoaded(false);
    setTimeout(() => setLoaded(true), COOLDOWN_MS);
    const id = newId();
    skyRef.current?.launch({ x, style, name: firstName(user), mine: true, size: 1.1 });
    skyRef.current?.mine.add(id);
    if (preview) return;
    try {
      const sent = await apiRequest('/launch/fireworks', { method: 'POST', body: JSON.stringify({ id, x, style, rehearsal: rehearsal || undefined }) });
      setTotal((current) => Math.max(current, sent.total));
    } catch (error) {
      if (error.status === 429) return;
      say(error.status ? error.message : 'No connection: only you saw that one.');
    }
  };

  const onSkyTap = (e) => {
    if (!canLaunch || e.target.closest('a, button, label, input')) return;
    if (!user) { setNudge((n) => n + 1); return; }
    launch(skyRef.current?.fromScreen(e.clientX));
  };

  const replay = () => {
    skyRef.current?.clear();
    pretend.current = { from: REPLAY_S, start: performance.now() };
    seen.current = REPLAY_S;
    showUntil.current = 0;
    setReplaying(true);
    setLeft(REPLAY_S);
  };

  const share = async () => {
    const url = `${siteOrigin()}/2027`;
    const text = live
      ? 'Hello, 2027! Launch a firework with your name on the CodeSphere sky:'
      : 'Count down to 2027 with CodeSphere. At midnight we light up the sky together:';
    try {
      if (navigator.share) await navigator.share({ title: 'CodeSphere v2027.0', text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        say('Link copied. Send it to your friends.');
      }
    } catch {
      // Closed the share sheet.
    }
  };

  const lines = linesAt(left, stats);
  const calendar = getCalendarUrl({
    title: 'CodeSphere v2027.0: New Year launch',
    date: show.at - 30 * 60 * 1000,
    endDate: show.at + 15 * 60 * 1000,
    description: `Count down together and light up the sky: ${siteOrigin()}/2027`,
  });
  const tag = replaying ? 'Replay' : preview ? 'Preview' : show.rehearsal ? 'Rehearsal' : '';
  const news = live ? 'Happy New Year! Hello, 2027.'
    : left === FINAL_S ? 'Ten seconds left.'
      : left <= CLOSING_S && left > CLOSING_S - 3 ? 'One minute left.' : '';

  return (
    <main className={`ln-stage is-${phase} ${still ? 'is-still' : ''} ${live && -left >= DOCK_AFTER_S ? 'is-open' : ''}`} onPointerDown={onSkyTap} onClick={onFirstTap}>
      <div className="ln-stars" aria-hidden="true" />
      <canvas ref={skyCanvas} className="ln-canvas ln-sky" aria-hidden="true" />
      <div className="ln-campus" role="img" aria-label="The college campus at night, with lights on in the windows" />
      <div className="ln-flash" ref={flash} aria-hidden="true" />
      <canvas ref={topCanvas} className="ln-canvas ln-top" aria-hidden="true" />
      <p className="visually-hidden" aria-live="assertive">{news}</p>

      <header className="ln-head">
        <Link to="/" className="ln-home"><i className="bi bi-arrow-left" aria-hidden="true" /> CodeSphere</Link>
        <div className="ln-head-right">
          {tag && <span className="ln-tag">{tag}</span>}
          {watching > 0 && !preview && <span className="ln-here"><i aria-hidden="true" /> {watching.toLocaleString('en-IN')} here</span>}
          <button type="button" className={`ln-round ${soundOn ? '' : 'is-off'}`} onClick={toggleSound} aria-pressed={soundOn} aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'} title={soundOn ? 'Sound off' : 'Sound on'}>
            <i className={`bi ${soundOn ? 'bi-volume-up-fill' : 'bi-volume-mute'}`} aria-hidden="true" />{!soundOn && <span aria-hidden="true">Tap for sound</span>}
          </button>
        </div>
      </header>

      {!live && (
        <section className="ln-wait">
          {phase !== 'final' && (
            <>
              <h1 className="ln-title">{phase === 'waiting' ? 'CodeSphere v2027.0 goes live in' : phase === 'boot' ? 'Releasing v2027.0' : 'Closing 2026'}</h1>
              <Countdown left={left} />
            </>
          )}
          <Terminal lines={lines} innerRef={term} />
          {phase === 'waiting' && (
            <div className="ln-actions">
              <a className="ln-btn" href={calendar} target="_blank" rel="noopener noreferrer"><i className="bi bi-calendar-plus" aria-hidden="true" /> Remind me</a>
              <button type="button" className="ln-btn" onClick={share}><i className="bi bi-send" aria-hidden="true" /> Invite friends</button>
            </div>
          )}
        </section>
      )}

      {phase === 'final' && <div className="ln-big" key={left} aria-hidden="true">{left}</div>}

      {live && (
        <section className="ln-live">
          <h1 className="ln-hello">Hello, 2027</h1>
          <p className="ln-sub">v2027.0 is live. Happy New Year from CodeSphere.</p>
        </section>
      )}

      {live && -left >= DOCK_AFTER_S && !replaying && (
        <section className="ln-dock" aria-label="Launch a firework">
          {hunt && -left >= HINT_AFTER_S && (
            <Link to="/hunt" className="ln-hint"><b>warn</b> <span>first commit of 2027 not found</span></Link>
          )}
          {canLaunch && user && (
            <div className="ln-panel">
              <fieldset className="ln-styles">
                <legend className="visually-hidden">Firework</legend>
                {STYLES.map((s) => (
                  <label key={s.id} className={style === s.id ? 'is-on' : ''}>
                    <input type="radio" name="style" className="visually-hidden" checked={style === s.id} onChange={() => setStyle(s.id)} />
                    <i className={`bi ${s.icon}`} aria-hidden="true" /> <span>{s.label}</span>
                  </label>
                ))}
              </fieldset>
              <button type="button" className={`ln-fire ${loaded ? '' : 'is-loading'}`} onClick={() => launch()} aria-disabled={!loaded}>
                <span>Launch as {firstName(user)}</span>
              </button>
            </div>
          )}
          {canLaunch && !user && (
            <div className="ln-panel ln-guest" key={nudge} data-nudge={nudge > 0 || undefined}>
              <p>Put your name in the sky</p>
              <Link to="/register" className="ln-fire"><span>Join to launch yours</span></Link>
              <Link to="/login" className="ln-link">I have an account</Link>
            </div>
          )}
          {!show.fireworks && <p className="ln-paused">Fireworks are paused for a moment.</p>}
          <div className="ln-row">
            {total > 0 && !preview && <span className="ln-total">{total.toLocaleString('en-IN')} launched by members</span>}
            <button type="button" className="ln-link" onClick={replay}><i className="bi bi-arrow-counterclockwise" aria-hidden="true" /> Replay midnight</button>
            <button type="button" className="ln-link" onClick={share}><i className="bi bi-send" aria-hidden="true" /> Share</button>
          </div>
        </section>
      )}

      <p className={`ln-note ${note ? 'is-on' : ''}`} role="status">{note}</p>
    </main>
  );
}

// /2027: the New Year launch. ?rehearsal=<key> opens a private rehearsal;
// ?preview=<seconds> lets an admin see midnight early, on their screen only.
export default function Launch2027() {
  useSeo({
    title: 'Hello, 2027',
    path: '/2027',
    description: 'Count down to 2027 with CodeSphere, the coding club at AGEMC, and light up the sky together at midnight.',
    noindex: true,
  });
  const { user, token } = useAuth();
  const [params] = useSearchParams();
  const rehearsal = params.get('rehearsal') || '';
  const preview = isAdminUser(user) ? Math.min(1900, Math.max(0, Number(params.get('preview')) || 0)) : 0;
  const skyRef = useRef(null);

  const onFireworks = useCallback((list, more) => {
    const sky = skyRef.current;
    if (!sky || document.hidden) return;
    list.forEach((f) => {
      if (sky.mine.delete(f.id)) return; // already on my screen
      sky.later(Math.random() * 380, () => sky.launch({ x: f.x, style: f.style, name: f.name }));
    });
    for (let i = 0; i < Math.min(6, more); i += 1) sky.later(Math.random() * 380, () => sky.launch({ size: 0.8 }));
  }, []);

  const launch = useLaunch({ rehearsal, token, onFireworks });

  if (!launch.show) {
    return (
      <main className="ln-stage is-waiting">
        <div className="ln-stars" aria-hidden="true" />
        <div className="ln-campus" aria-hidden="true" />
        <p className="ln-loading" role="status">Connecting…</p>
      </main>
    );
  }
  if (!launch.show.open) return <Navigate to="/" replace />;
  return <Stage key={`${rehearsal}|${preview}`} {...launch} rehearsal={rehearsal} preview={preview} user={user} token={token} skyRef={skyRef} />;
}
