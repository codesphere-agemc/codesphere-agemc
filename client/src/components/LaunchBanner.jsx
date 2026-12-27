import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { clockParts } from '../launch/timeline';
import '../css/Launch2027.css';

const HIDE_KEY = 'codesphere_launch_invite_hidden'; // for this visit

const hidden = () => {
  try {
    return sessionStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
};

// Home page: the way to the New Year launch (/2027), once an admin turns it on.
export default function LaunchBanner() {
  const [show, setShow] = useState(null); // { at, endsAt, offset }
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (hidden()) return undefined;
    let alive = true;
    apiRequest('/launch').then((r) => {
      // Admins can open a launch that is still off, but the invitation waits for everyone.
      if (alive && r.open && r.enabled) {
        setNow(Date.now());
        setShow({ at: r.at, endsAt: r.endsAt, offset: r.now - Date.now() });
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const left = show ? (show.at - now - show.offset) / 1000 : 0;
  const soon = left > 0 && left < 3600;
  useEffect(() => {
    if (!show) return undefined;
    const timer = setInterval(() => setNow(Date.now()), soon ? 1000 : 30000);
    return () => clearInterval(timer);
  }, [show, soon]);

  if (!show || now + show.offset > show.endsAt) return null;

  const { days, hours, minutes, seconds } = clockParts(left);
  const when = days > 0 ? `${days}d ${Number(hours)}h` : Number(hours) > 0 ? `${Number(hours)}h ${Number(minutes)}m` : `${minutes}:${seconds}`;
  const hide = () => {
    try {
      sessionStorage.setItem(HIDE_KEY, '1');
    } catch {
      // Hidden until the page reloads.
    }
    setShow(null);
  };

  return (
    <aside className="ln-invite" aria-label="New Year launch">
      <Link to="/2027">
        <span>
          <b>{left > 0 ? `2027 goes live in ${when}` : 'Hello, 2027!'}</b>
          <small>{left > 0 ? 'Count down with the club' : 'Put your name in the sky'}</small>
        </span>
        <span className="ln-invite-go">{left > 0 ? 'Join in' : 'Launch'}</span>
      </Link>
      <button type="button" onClick={hide} aria-label="Hide"><i className="bi bi-x-lg" aria-hidden="true" /></button>
    </aside>
  );
}
