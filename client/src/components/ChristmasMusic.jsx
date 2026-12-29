import { useCallback, useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { CarolPlayer } from '../lib/carols';
import '../css/ChristmasMusic.css';

// Jingle Bells on every page of the Christmas version, in the festive season.
// It keeps playing when the visitor moves between pages or switches to another
// browser tab. It's on by default: browsers only allow sound after the visitor
// interacts, so it starts at once when the browser allows it, otherwise on
// their first click, tap or key press. Pausing lasts until the browser tab
// closes, so every new visit starts with the music on.
const PREF_KEY = 'codesphere_xmas_music'; // 'off' once the visitor pauses (this visit only)

const read = (key) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
};
// Earlier builds kept 'off' in localStorage for good; start fresh.
try {
  localStorage.removeItem(PREF_KEY);
} catch {
  // Storage blocked: nothing saved to clear.
}

export default function ChristmasMusic() {
  const { festive } = useTheme();
  const active = festive;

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

  // On by default: try straight away (allowed when the visitor has already
  // interacted with the site), and otherwise start on the first interaction
  // anywhere except the button itself (its own click handles that).
  useEffect(() => {
    if (!active || read(PREF_KEY) === 'off') return undefined;
    if (navigator.userActivation?.hasBeenActive) play();
    const events = ['pointerdown', 'keydown', 'touchend'];
    const onFirst = (e) => {
      if (e.target instanceof Element && e.target.closest('.xm-music-btn')) return;
      events.forEach((name) => window.removeEventListener(name, onFirst));
      play();
    };
    events.forEach((name) => window.addEventListener(name, onFirst));
    return () => events.forEach((name) => window.removeEventListener(name, onFirst));
  }, [active, play]);

  // Leaving the Christmas version (or the festive season) silences the music;
  // coming back picks it up again if it was playing. Changing pages doesn't:
  // this component stays mounted above the routes.
  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    if (active && playing) p.start().catch(() => {});
    else p.pause();
  }, [active, playing]);

  useEffect(() => () => playerRef.current?.close(), []);

  if (!active) return null;

  // One round pause/resume button, like the Winter version's, on every page.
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
