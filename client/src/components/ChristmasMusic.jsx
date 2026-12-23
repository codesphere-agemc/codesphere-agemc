import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { CarolPlayer } from '../lib/carols';
import '../css/ChristmasMusic.css';

// Carols on the home page of the Christmas version, in the festive season.
// Browsers only allow sound after the visitor interacts, so the music starts
// on their first click or key press, unless they paused it on an earlier visit.
const PREF_KEY = 'codesphere_xmas_music'; // 'off' once the visitor pauses

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
};

export default function ChristmasMusic() {
  const { festive } = useTheme();
  const { pathname } = useLocation();
  const active = festive && pathname === '/';

  const playerRef = useRef(null);
  const [playing, setPlaying] = useState(false);

  const play = useCallback(() => {
    if (!playerRef.current) playerRef.current = new CarolPlayer();
    playerRef.current.start().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }, []);

  const toggle = () => {
    if (playing) {
      playerRef.current?.pause();
      setPlaying(false);
      write(PREF_KEY, 'off');
    } else {
      play();
      write(PREF_KEY, 'on');
    }
  };

  // Start on the first interaction anywhere except the button itself
  // (its own click handles that).
  useEffect(() => {
    if (!active || read(PREF_KEY) === 'off') return undefined;
    const events = ['pointerdown', 'keydown', 'touchend'];
    const onFirst = (e) => {
      if (e.target instanceof Element && e.target.closest('.xm-music-btn')) return;
      events.forEach((name) => window.removeEventListener(name, onFirst));
      play();
    };
    events.forEach((name) => window.addEventListener(name, onFirst));
    return () => events.forEach((name) => window.removeEventListener(name, onFirst));
  }, [active, play]);

  // Leaving the home page or the Christmas version silences the music;
  // coming back picks it up again if it was playing.
  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    if (active && playing) p.start().catch(() => {});
    else p.pause();
  }, [active, playing]);

  // Hidden tab: go quiet, and carry on when the visitor comes back.
  useEffect(() => {
    if (!playing || !active) return undefined;
    const onVisibility = () => {
      if (document.hidden) playerRef.current?.pause();
      else playerRef.current?.start().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [playing, active]);

  useEffect(() => () => playerRef.current?.close(), []);

  if (!active) return null;

  // One round pause/resume button, like the Winter version's.
  return (
    <button
      type="button"
      className={`xm-music-btn ${playing ? 'is-playing' : ''}`}
      onClick={toggle}
      aria-label={playing ? 'Pause Christmas music' : 'Play Christmas music'}
      title={playing ? 'Pause Christmas music' : 'Play Christmas music'}
    >
      <i className={`bi ${playing ? 'bi-music-note-beamed' : 'bi-volume-mute-fill'}`} aria-hidden="true" />
    </button>
  );
}
