import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminCapsule from '../components/AdminCapsule';
import AdminChangelog from '../components/AdminChangelog';
import AdminHunt from '../components/AdminHunt';
import Navbar from '../components/Navbar';
import { apiRequest } from '../lib/api';
import { siteOrigin } from '../lib/platform';
import '../css/SiteVersions.css';
import '../css/Launch2027.css';

const time = (date) => new Date(date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

// Admin: the New Year launch (/2027). Turn it on, pause the fireworks, preview
// midnight, and run a private rehearsal.
export default function AdminNewYear() {
  const [data, setData] = useState(null);
  const [at, setAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', error: false });

  useEffect(() => {
    apiRequest('/launch/admin').then(setData).catch((e) => setMsg({ text: e.message, error: true }));
  }, []);

  const save = async (body, done) => {
    setSaving(true);
    setMsg({ text: '', error: false });
    try {
      setData(await apiRequest('/launch/admin', { method: 'PUT', body: JSON.stringify(body) }));
      setMsg({ text: done, error: false });
    } catch (e) {
      setMsg({ text: e.message, error: true });
    } finally {
      setSaving(false);
    }
  };

  const link = data?.rehearsal ? `${siteOrigin()}/2027?rehearsal=${data.rehearsal.key}` : '';
  const copy = () => navigator.clipboard.writeText(link)
    .then(() => setMsg({ text: 'Rehearsal link copied.', error: false }))
    .catch(() => setMsg({ text: 'Select the link and copy it.', error: true }));

  const toggles = data && [
    {
      id: 'enabled', icon: 'bi-broadcast', title: 'New Year launch', on: data.enabled,
      text: 'Shows the countdown at /2027 to everyone, with an invitation on the home page.',
      done: (on) => (on ? 'The launch is live for everyone.' : 'The launch is hidden. Only admins can open it.'),
    },
    {
      id: 'fireworks', icon: 'bi-stars', title: 'Members’ fireworks', on: data.fireworks,
      text: 'Turn this off to pause fireworks with names. The countdown and the opening show keep going.',
      done: (on) => (on ? 'Members can launch fireworks.' : 'Members’ fireworks are paused.'),
    },
  ];

  return (
    <>
      <Navbar />
      <main className="sv-page">
        <div className="container sv-body">
          <header className="sv-head">
            <h1><i className="bi bi-stars" aria-hidden="true" /> New Year launch</h1>
            <p className="sv-muted">Midnight is {data ? time(data.at) : '1 January 2027'}, India time. {data?.total > 0 ? `${data.total.toLocaleString('en-IN')} fireworks launched so far.` : ''}</p>
          </header>

          {msg.text && <p className={`sv-msg ${msg.error ? 'is-error' : ''}`} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
          {!data && !msg.error && <p className="sv-muted">Loading…</p>}

          {data && (
            <ul className="ny-list">
              {toggles.map((t) => (
                <li key={t.id} className={`sv-card ${t.on ? 'is-live' : ''}`}>
                  <span className="sv-icon" aria-hidden="true"><i className={`bi ${t.icon}`} /></span>
                  <div className="sv-main">
                    <div className="sv-title"><h2>{t.title}</h2><span className={`sv-pill ${t.on ? 'on' : ''}`}>{t.on ? 'On' : 'Off'}</span></div>
                    <p className="sv-muted">{t.text}</p>
                  </div>
                  <div className="sv-toggle">
                    <label htmlFor={`ny-${t.id}`}>{t.on ? 'On' : 'Off'}</label>
                    <input id={`ny-${t.id}`} type="checkbox" role="switch" className="sv-switch" checked={t.on} disabled={saving} onChange={() => save({ [t.id]: !t.on }, t.done(!t.on))} />
                  </div>
                </li>
              ))}

              <li className="sv-card">
                <span className="sv-icon" aria-hidden="true"><i className="bi bi-eye" /></span>
                <div className="sv-main">
                  <div className="sv-title"><h2>Preview</h2></div>
                  <p className="sv-muted">See any moment on your screen only. Nobody else sees it.</p>
                  <div className="ny-row">
                    <Link className="sv-btn" to="/2027">Right now</Link>
                    <Link className="sv-btn" to="/2027?preview=310">5 minutes before</Link>
                    <Link className="sv-btn" to="/2027?preview=65">Last minute</Link>
                    <Link className="sv-btn" to="/2027?preview=13">Midnight</Link>
                  </div>
                </div>
              </li>

              <li className={`sv-card ${data.rehearsal ? 'is-live' : ''}`}>
                <span className="sv-icon" aria-hidden="true"><i className="bi bi-people" /></span>
                <div className="sv-main">
                  <div className="sv-title"><h2>Rehearsal</h2>{data.rehearsal && <span className="sv-pill on">Midnight at {time(data.rehearsal.at)}</span>}</div>
                  <p className="sv-muted">A private link with its own midnight. Anyone with the link can join, and members can launch fireworks together. It stops working 3 hours later.</p>
                  {data.rehearsal ? (
                    <div className="ny-row">
                      <input readOnly value={link} aria-label="Rehearsal link" onFocus={(e) => e.target.select()} />
                      <button type="button" className="sv-btn" onClick={copy}>Copy link</button>
                      <Link className="sv-btn" to={`/2027?rehearsal=${data.rehearsal.key}`}>Open</Link>
                      <button type="button" className="sv-btn" disabled={saving} onClick={() => save({ rehearsalAt: null }, 'The rehearsal link no longer works.')}>End rehearsal</button>
                    </div>
                  ) : (
                    <div className="ny-row">
                      <label htmlFor="ny-at" className="sv-muted">Midnight at</label>
                      <input id="ny-at" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
                      <button type="button" className="sv-btn" disabled={saving || !at} onClick={() => save({ rehearsalAt: new Date(at).toISOString() }, 'Rehearsal ready. Share the link.')}>Create link</button>
                      <button type="button" className="sv-btn" disabled={saving} onClick={() => save({ rehearsalAt: new Date(Date.now() + 5 * 60000).toISOString() }, 'Rehearsal ready: midnight is in 5 minutes.')}>In 5 minutes</button>
                    </div>
                  )}
                </div>
              </li>
            </ul>
          )}
          <AdminChangelog />
          <AdminCapsule />
          <AdminHunt />
        </div>
      </main>
    </>
  );
}
