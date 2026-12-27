import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';

// Admin: turn the 2026 changelog (/2026) on or off.
export default function AdminChangelog() {
  const [on, setOn] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', error: false });

  useEffect(() => {
    apiRequest('/changelog/status').then((r) => setOn(r.enabled)).catch((e) => setMsg({ text: e.message, error: true }));
  }, []);

  const toggle = async () => {
    setSaving(true);
    try {
      const { enabled } = await apiRequest('/changelog/admin', { method: 'PUT', body: JSON.stringify({ enabled: !on }) });
      setOn(enabled);
      setMsg({ text: enabled ? 'The 2026 changelog is live for everyone.' : 'The 2026 changelog is hidden. Only admins can open it.', error: false });
    } catch (e) {
      setMsg({ text: e.message, error: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="ny-changelog">
      <h2 id="ny-changelog" className="ny-heading">The 2026 changelog</h2>
      <p className="sv-muted">Every member’s year as release notes, with a card to share. Counts up to midnight on 31 December.</p>
      {msg.text && <p className={`sv-msg ${msg.error ? 'is-error' : ''}`} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
      {on !== null && (
        <ul className="ny-list">
          <li className={`sv-card ${on ? 'is-live' : ''}`}>
            <span className="sv-icon" aria-hidden="true"><i className="bi bi-journal-code" /></span>
            <div className="sv-main">
              <div className="sv-title"><h2>2026 changelog</h2><span className={`sv-pill ${on ? 'on' : ''}`}>{on ? 'On' : 'Off'}</span></div>
              <p className="sv-muted">Shows it at /2026, with an invitation on the home page. Members see their own year; guests see the club’s.</p>
              <div className="ny-row"><Link className="sv-btn" to="/2026">See it now</Link></div>
            </div>
            <div className="sv-toggle">
              <label htmlFor="ny-changelog-on">{on ? 'On' : 'Off'}</label>
              <input id="ny-changelog-on" type="checkbox" role="switch" className="sv-switch" checked={on} disabled={saving} onChange={toggle} />
            </div>
          </li>
        </ul>
      )}
    </section>
  );
}
