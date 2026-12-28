import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useBirthday } from '../context/BirthdayContext';
import { pushStatus, sendTestPush, turnOnPush } from '../lib/webPush';
import '../css/PushPrompt.css';

const KEY = 'codesphere_push_asked';
const ASK_AGAIN_MS = 14 * 24 * 60 * 60 * 1000;
// Not over tests, editors, check-in or the New Year pages.
const SKIP = /^\/(p\/|2026|2027|hunt|capsule|certificate|check-in|feedback|playground|aptitude\/(exam|practice|daily)|reverse-coding\/|login|register|admin\/)|\/(new|edit)$/;
const isPhone = () => /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const askedAt = () => {
  try {
    return Number(localStorage.getItem(KEY) || 0);
  } catch {
    return Date.now(); // it couldn't remember a "Not now"
  }
};
const markAsked = () => {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch { /* Storage is off. */ }
};

// Asks members on a phone to turn notifications on. Without this the switch is
// only in the bell (components/DeviceNotifications.jsx). The browser's own
// permission box opens from the button, never by itself.
export default function PushPrompt() {
  const { user, token } = useAuth();
  const { birthday } = useBirthday();
  const { pathname } = useLocation();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!token || !isPhone() || Date.now() - askedAt() < ASK_AGAIN_MS) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      pushStatus().then((s) => alive && setStatus(s)).catch(() => {});
    }, 5000);
    return () => { alive = false; clearTimeout(timer); setStatus(''); };
  }, [token]);

  useEffect(() => {
    if (status !== 'on') return undefined;
    const timer = setTimeout(() => setStatus(''), 5000);
    return () => clearTimeout(timer);
  }, [status]);

  const justOn = status === 'on' && note;
  if (!justOn && status !== 'off' && status !== 'needs-home-screen') return null;
  if (!token || user?.needsDetails || birthday || SKIP.test(pathname)) return null;

  const later = () => {
    markAsked();
    setStatus('');
  };
  const turnOn = async () => {
    setBusy(true);
    setNote('');
    try {
      const next = await turnOnPush();
      markAsked();
      if (next === 'on') {
        setNote('Notifications are on. A test one is on its way.');
        sendTestPush().catch(() => {});
      }
      setStatus(next === 'off' ? '' : next); // they closed the browser's box
    } catch (error) {
      setNote(error.message || 'That didn’t work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="push-ask" aria-label="Phone notifications">
      <i className="bi bi-bell" aria-hidden="true" />
      <div className="push-ask-text">
        {justOn ? <p role="status">{note}</p> : (
          <>
            <strong>Get CodeSphere updates on your phone</strong>
            <p>
              {status === 'off'
                ? 'Events, results and replies reach you right away, even with the site closed.'
                : 'Tap Share, then Add to Home Screen. Open CodeSphere from there to turn notifications on.'}
            </p>
            {note && <p role="alert">{note}</p>}
            <div className="push-ask-actions">
              {status === 'off' && <button type="button" className="is-primary" onClick={turnOn} disabled={busy}>{busy ? 'Turning on…' : 'Turn on'}</button>}
              <button type="button" onClick={later} disabled={busy}>{status === 'off' ? 'Not now' : 'Got it'}</button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
