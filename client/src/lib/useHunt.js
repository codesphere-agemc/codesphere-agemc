import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getHunt, onHuntChange } from './hunt';

const LONGEST_TIMER_MS = 6 * 3600 * 1000;

/** The hunt while it is on, as { hunt, now } on the server's clock; hunt is null before, after and when it is off. */
export function useHunt() {
  const { token } = useAuth();
  const [hunt, setHunt] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    const load = (fresh) => getHunt(token, { fresh }).then((r) => {
      if (!alive) return;
      setNow(Date.now() + r.offset);
      setHunt(r.open && !r.ended ? r : null);
    }).catch(() => {});
    load(false);
    const stop = onHuntChange(() => load(true));
    return () => { alive = false; stop(); };
  }, [token]);

  // The countdown, and a fresh look when the next clue opens.
  const offset = hunt?.offset || 0;
  const next = hunt?.days.find((d) => !d.open)?.opensAt || 0;
  useEffect(() => {
    if (!hunt) return undefined;
    const timer = setInterval(() => setNow(Date.now() + offset), 20000);
    const wait = next - Date.now() - offset;
    const opening = next && wait < LONGEST_TIMER_MS
      ? setTimeout(() => getHunt(token, { fresh: true }).then((r) => { setNow(Date.now() + r.offset); setHunt(r.open && !r.ended ? r : null); }).catch(() => {}), Math.max(0, wait) + 1000 + Math.random() * 4000)
      : null;
    return () => { clearInterval(timer); clearTimeout(opening); };
  }, [hunt, next, offset, token]);

  return { hunt, now };
}
