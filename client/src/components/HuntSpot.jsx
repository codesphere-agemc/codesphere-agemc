import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getHunt, lookHere, onHuntChange } from '../lib/hunt';
import HuntClue from './HuntClue';
import '../css/Hunt.css';

const QUIET = /^\/(2027|hunt|login|register|reset-password|admin)/;
const LONGEST_TIMER_MS = 6 * 3600 * 1000;

// While the hunt is on: a scrap of the lost commit at the edge of the page that
// hides the next clue. Which page that is, only the server knows.
export default function HuntSpot() {
  const { pathname } = useLocation();
  const { user, token } = useAuth();
  const [spot, setSpot] = useState(null); // { path, day }
  const [open, setOpen] = useState(false);
  const signedIn = Boolean(user && token);

  const look = useCallback(async (fresh = false) => {
    const hunt = await getHunt(token, { fresh });
    if (!hunt.open || hunt.ended) return { day: null, next: 0 };
    const next = hunt.days.find((d) => !d.open)?.opensAt;
    const day = hunt.days.some((d) => d.open && !d.solved) ? await lookHere(pathname) : null;
    return { day, next: next ? next - Date.now() - hunt.offset : 0 };
  }, [pathname, token]);

  useEffect(() => {
    if (!signedIn || QUIET.test(pathname)) return undefined;
    let alive = true;
    let timer = null;
    const run = (fresh) => look(fresh).then(({ day, next }) => {
      if (!alive) return;
      setSpot(day ? { path: pathname, day } : null);
      // Already here at 7 PM: look again, spread over a few seconds.
      if (next > 0 && next < LONGEST_TIMER_MS) timer = setTimeout(() => run(true), next + 500 + Math.random() * 4000);
    }).catch(() => {});
    run(false);
    return () => { alive = false; clearTimeout(timer); };
  }, [signedIn, pathname, look]);

  // Solved here: the scrap goes once the window is closed.
  const [solved, setSolved] = useState(false);
  useEffect(() => onHuntChange(() => setSolved(true)), []);

  if (!signedIn || spot?.path !== pathname) return null;
  const close = () => {
    setOpen(false);
    if (solved) {
      setSpot(null);
      setSolved(false);
    }
  };
  return (
    <>
      <button type="button" className="hu-scrap" onClick={() => { setSolved(false); setOpen(true); }}>
        <span aria-hidden="true">{'{ ? }'}</span>
        <span className="visually-hidden">A piece of the lost commit is hiding here. Open clue {spot.day}.</span>
      </button>
      {open && <HuntClue day={spot.day} path={pathname} onClose={close} />}
    </>
  );
}
