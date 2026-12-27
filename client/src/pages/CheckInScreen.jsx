import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import logo from '../assets/logo.webp';
import { apiRequest } from '../lib/api';
import { checkInPath, eventDay, eventTime } from '../lib/eventDay';
import { siteOrigin } from '../lib/platform';
import { qrPath } from '../lib/qr';
import { useSeo } from '../lib/seo';
import '../css/EventDay.css';

const COUNT_MS = 5000;
const STALE_MS = 60 * 1000; // a code this old no longer works

// Keeps the laptop's screen on while the code is showing.
function useScreenOn(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return undefined;
    let lock = null;
    const ask = () => {
      if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').then((l) => { lock = l; }).catch(() => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      document.removeEventListener('visibilitychange', ask);
      lock?.release().catch(() => {});
    };
  }, [on]);
}

// /admin/events/:id/check-in: put this on the projector at the door.
export default function CheckInScreen() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  useSeo({ title: 'Check-in screen', path: `/admin/events/${id}/check-in`, noindex: true });
  useScreenOn(data?.state === 'open');

  // New counts every few seconds, and at the moment the code changes.
  useEffect(() => {
    let gone = false;
    let timer = 0;
    let loadedAt = 0;
    const load = async () => {
      let wait = COUNT_MS;
      try {
        const next = await apiRequest(`/events/admin/${id}/check-in`);
        if (gone) return;
        loadedAt = Date.now();
        setData(next);
        setError('');
        setStale(false);
        if (next.refreshIn) wait = Math.min(wait, next.refreshIn + 150);
      } catch (e) {
        if (gone) return;
        setError(e.message);
        setStale(Date.now() - loadedAt > STALE_MS);
      }
      timer = setTimeout(load, wait);
    };
    load();
    return () => { gone = true; clearTimeout(timer); };
  }, [id]);

  const code = data?.code;
  const qr = useMemo(() => (code ? qrPath(`${siteOrigin()}${checkInPath(id)}?c=${code}`) : null), [code, id]);
  const event = data?.event;

  return (
    <main className="ed-page ed-screen">
      <header>
        <img src={logo} alt="CodeSphere" />
        <Link to="/admin" state={{ activeSection: 'attendance' }}><i className="bi bi-x-lg" aria-hidden="true" /> Close</Link>
      </header>
      {!data && <p className="ed-soft ed-screen-wait" role="status">{error || 'Loading check-in…'}</p>}
      {data && (
        <div className="ed-screen-body">
          <div className="ed-qr">
            {qr && !stale ? (
              <svg viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label="QR code for checking in" shapeRendering="crispEdges">
                <rect width={qr.size} height={qr.size} fill="#fff" />
                <path d={qr.path} fill="#0b1b2c" />
              </svg>
            ) : (
              <p>
                {stale && 'No connection. The code comes back as soon as it does.'}
                {!stale && data.state === 'early' && `Check-in opens on ${eventDay(data.opensAt)} at ${eventTime(data.opensAt)}.`}
                {!stale && data.state === 'closed' && `Check-in closed on ${eventDay(data.closesAt)} at ${eventTime(data.closesAt)}.`}
                {!stale && data.state === 'draft' && 'Publish this event first. Then check-in can open.'}
              </p>
            )}
          </div>
          <div className="ed-screen-text">
            <h1>{event.title}</h1>
            {data.state === 'open' && <p className="ed-how">Scan with your phone’s camera to check in.</p>}
            <p className="ed-count"><strong>{data.present}</strong> here now</p>
            <p className="ed-soft">{data.registeredHere} of {data.registered} who registered{data.walkIns > 0 && `, and ${data.walkIns} who walked in`}</p>
            {error && !stale && <p className="ed-warn" role="status">Connection problem. Trying again…</p>}
          </div>
        </div>
      )}
    </main>
  );
}
