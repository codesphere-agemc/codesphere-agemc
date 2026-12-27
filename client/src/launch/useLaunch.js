import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { openLaunchStream } from '../lib/realtime';

// The launch as the server sees it: may I see it, when is midnight, who is
// here. The last answer is kept, so if the server is busy or the connection
// drops at midnight the countdown still finishes on this screen.
const KEEP_KEY = 'codesphere_launch_2027';
const RETRY_MS = 4000;

const recall = () => {
  try {
    return JSON.parse(localStorage.getItem(KEEP_KEY) || 'null');
  } catch {
    return null;
  }
};
const keep = (show) => {
  try {
    if (show) localStorage.setItem(KEEP_KEY, JSON.stringify({ open: true, at: show.at, endsAt: show.endsAt }));
    else localStorage.removeItem(KEEP_KEY);
  } catch {
    // Storage blocked: nothing kept.
  }
};

/** onFireworks(list, more) is called for other people's fireworks. */
export function useLaunch({ rehearsal, token, onFireworks }) {
  const [show, setShow] = useState(null); // null: loading; { open: false }: nothing to see
  const [watching, setWatching] = useState(0);
  const [total, setTotal] = useState(0);
  // Server time = this page's own steady timer + offset, so a phone with the
  // wrong time (or one that changes it) still celebrates at the right moment.
  const [startOffset] = useState(() => Date.now() - performance.now());
  const offset = useRef(startOffset);
  const handler = useRef(onFireworks);
  useEffect(() => { handler.current = onFireworks; }, [onFireworks]);

  const now = useCallback(() => performance.now() + offset.current, []);
  const query = rehearsal ? `?rehearsal=${encodeURIComponent(rehearsal)}` : '';

  // The quickest of four answers is the closest to the server's real time.
  const syncClock = useCallback(async () => {
    let best = null;
    for (let i = 0; i < 4; i += 1) {
      const sent = performance.now();
      try {
        const { now: serverNow } = await apiRequest('/launch/clock');
        const got = performance.now();
        if (!best || got - sent < best.trip) best = { trip: got - sent, offset: serverNow - (sent + got) / 2 };
      } catch {
        // Try the next one.
      }
    }
    if (best) offset.current = best.offset;
  }, []);

  useEffect(() => {
    let alive = true;
    let timer = null;
    const load = async () => {
      try {
        const sent = performance.now();
        const data = await apiRequest(`/launch${query}`);
        if (!alive) return;
        // A first guess at the time, until the closer match below.
        offset.current = data.now - (sent + performance.now()) / 2;
        setShow(data);
        if (!rehearsal) keep(data.open ? data : null);
        if (data.open) {
          setWatching(data.watching || 0);
          setTotal(data.total || 0);
          syncClock();
        }
      } catch {
        if (!alive) return;
        const kept = rehearsal ? null : recall();
        if (kept) setShow((current) => current || { ...kept, fireworks: true, names: [], offline: true });
        timer = setTimeout(load, RETRY_MS);
      }
    };
    load();
    // Timers stop while a phone sleeps, so match the clock again on waking.
    const onVisible = () => { if (document.visibilityState === 'visible') syncClock(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [query, rehearsal, token, syncClock]);

  const open = Boolean(show?.open);
  useEffect(() => {
    if (!open) return undefined;
    return openLaunchStream(query, {
      watching: ({ n }) => setWatching(n),
      fireworks: ({ list = [], more = 0, total: sum }) => {
        if (sum) setTotal((current) => Math.max(current, sum));
        handler.current?.(list, more);
      },
      config: ({ fireworks }) => setShow((current) => (current ? { ...current, fireworks } : current)),
    });
  }, [open, query]);

  return { show, watching, total, setTotal, now };
}
