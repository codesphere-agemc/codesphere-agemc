import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import logo from '../assets/logo.webp';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { checkInPath, eventDay, eventTime } from '../lib/eventDay';
import { useSeo } from '../lib/seo';
import '../css/EventDay.css';

// The pass a scan gives is kept in this tab, so it survives signing in.
const key = (id) => `cs_check_in_${id}`;
const kept = (id) => {
  try { return JSON.parse(sessionStorage.getItem(key(id))); } catch { return null; }
};
const keep = (id, value) => {
  try { sessionStorage.setItem(key(id), JSON.stringify(value)); } catch { /* only lost if they still have to sign in */ }
};

const post = (path, body) => apiRequest(path, { method: 'POST', body: JSON.stringify(body) });

const TROUBLE = {
  expired: { icon: 'bi-qr-code-scan', title: 'Scan again' },
  early: { icon: 'bi-clock', title: 'A little early' },
  closed: { icon: 'bi-door-closed', title: 'Check-in is closed' },
  'marked-absent': { icon: 'bi-person-exclamation', title: 'See the organisers' },
};

// /check-in/:id?c=CODE: where the QR code at the door leads.
export default function CheckIn() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const code = params.get('c');
  const navigate = useNavigate();
  const { user } = useAuth();
  const [scan, setScan] = useState(() => (code ? null : kept(id))); // { pass, event }
  const [done, setDone] = useState(null);
  const [error, setError] = useState(null);
  const [tries, setTries] = useState(0);
  useSeo({ title: 'Check in', path: checkInPath(id), noindex: true });

  // 1. Swap the code on the screen for a pass, then take it out of the address.
  useEffect(() => {
    if (!code) return undefined;
    let gone = false;
    post(`/events/${id}/check-in/scan`, { code })
      .then((found) => {
        if (gone) return;
        keep(id, found);
        setScan(found);
        setError(null);
        navigate(checkInPath(id), { replace: true });
      })
      .catch((e) => { if (!gone) setError(e); });
    return () => { gone = true; };
  }, [code, id, navigate, tries]);

  // 2. Once signed in, use the pass.
  const pass = scan?.pass;
  const isMember = user?.role === 'user';
  useEffect(() => {
    if (!pass || !isMember) return undefined;
    let gone = false;
    post(`/events/${id}/check-in`, { pass })
      .then((result) => { if (!gone) { setDone(result); setError(null); } })
      .catch((e) => { if (!gone) setError(e); });
    return () => { gone = true; };
  }, [pass, isMember, id, tries]);

  const event = done?.event || scan?.event;
  const reason = error?.data?.reason;
  const trouble = !scan && !code && !error ? TROUBLE.expired : error && (TROUBLE[reason] || { icon: 'bi-wifi-off', title: 'That didn’t work' });
  const state = done ? 'done' : trouble ? 'trouble' : !scan ? 'busy' : !user ? 'sign-in' : !isMember ? 'admin' : 'busy';

  return (
    <main className="ed-page ed-door">
      <Link to="/" className="ed-logo"><img src={logo} alt="CodeSphere" /></Link>
      <section className={`ed-card is-${state}`} aria-live="polite">
        {state === 'busy' && <p className="ed-soft">Checking you in…</p>}

        {state === 'done' && (
          <>
            <span className="ed-tick" aria-hidden="true"><i className="bi bi-check-lg" /></span>
            <h1>You’re checked in</h1>
            <p className="ed-event">{event.title}</p>
            <p className="ed-soft">{user.name}, {eventTime(done.at)}{done.walkIn ? '. We registered you too.' : ''}</p>
            <div className="ed-actions">
              {event.slug && <Link className="ed-btn is-main" to={`/events/${event.slug}`}>Event details</Link>}
              <Link className="ed-btn" to="/user/activities">My events</Link>
            </div>
          </>
        )}

        {state === 'sign-in' && (
          <>
            <h1>Almost in</h1>
            <p className="ed-event">{event.title}</p>
            <p className="ed-soft">Sign in and you’ll be checked in straight away. New here? Creating an account works too. You have 15 minutes.</p>
            <div className="ed-actions">
              <Link className="ed-btn is-main" to="/login" state={{ from: checkInPath(id) }}>Sign in</Link>
              <Link className="ed-btn" to="/register" state={{ from: checkInPath(id) }}>Create an account</Link>
            </div>
          </>
        )}

        {state === 'admin' && (
          <>
            <h1>This is for members</h1>
            <p className="ed-soft">You’re signed in as an admin. Sign in with your member account to check in to {event.title}, which starts on {eventDay(event.date)}.</p>
          </>
        )}

        {state === 'trouble' && (
          <>
            <span className="ed-tick is-trouble" aria-hidden="true"><i className={`bi ${trouble.icon}`} /></span>
            <h1>{trouble.title}</h1>
            <p className="ed-soft">{error?.message || 'Point your phone’s camera at the code on the screen at the event.'}</p>
            {error && !reason && <div className="ed-actions"><button type="button" className="ed-btn is-main" onClick={() => { setError(null); setTries((n) => n + 1); }}>Try again</button></div>}
          </>
        )}
      </section>
    </main>
  );
}
