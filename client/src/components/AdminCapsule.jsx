import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';

const time = (date) => new Date(date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

// Admin: the time capsule (/capsule). Turn it on, and take down a wish that
// doesn't belong. Letters can't be read here, or anywhere else.
export default function AdminCapsule() {
  const [data, setData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', error: false });

  useEffect(() => {
    apiRequest('/capsule/admin').then(setData).catch((e) => setMsg({ text: e.message, error: true }));
  }, []);

  const save = async (path, body, done) => {
    setSaving(true);
    try {
      setData(await apiRequest(`/capsule/admin${path}`, { method: 'PUT', body: JSON.stringify(body) }));
      setMsg({ text: done, error: false });
    } catch (e) {
      setMsg({ text: e.message, error: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="ny-capsule">
      <h2 id="ny-capsule" className="ny-heading">Time capsule and wishes</h2>
      <p className="sv-muted">Members write until the end of 6 January. Letters open on 31 December 2027.</p>
      {msg.text && <p className={`sv-msg ${msg.error ? 'is-error' : ''}`} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
      {data && (
        <ul className="ny-list">
          <li className={`sv-card ${data.enabled ? 'is-live' : ''}`}>
            <span className="sv-icon" aria-hidden="true"><i className="bi bi-envelope-paper" /></span>
            <div className="sv-main">
              <div className="sv-title"><h2>Time capsule</h2><span className={`sv-pill ${data.enabled ? 'on' : ''}`}>{data.enabled ? 'On' : 'Off'}</span></div>
              <p className="sv-muted">Shows it at /capsule, with an invitation on the home page. {data.letters} {data.letters === 1 ? 'letter' : 'letters'} sealed so far. Nobody can read them here.</p>
              <div className="ny-row"><Link className="sv-btn" to="/capsule">See it now</Link></div>
            </div>
            <div className="sv-toggle">
              <label htmlFor="ny-capsule-on">{data.enabled ? 'On' : 'Off'}</label>
              <input id="ny-capsule-on" type="checkbox" role="switch" className="sv-switch" checked={data.enabled} disabled={saving} onChange={() => save('', { enabled: !data.enabled }, data.enabled ? 'The time capsule is hidden. Sealed letters are kept.' : 'The time capsule is live for everyone.')} />
            </div>
          </li>
          <li className="sv-card">
            <span className="sv-icon" aria-hidden="true"><i className="bi bi-chat-heart" /></span>
            <div className="sv-main">
              <div className="sv-title"><h2>Wishes</h2></div>
              {data.wishes.length ? (
                <div className="ny-table ny-wishes">
                  <table>
                    <thead><tr><th>Wish</th><th>Name</th><th>Username</th><th>Sent</th><th><span className="visually-hidden">Action</span></th></tr></thead>
                    <tbody>
                      {data.wishes.map((w) => (
                        <tr key={w.id}>
                          <td>{w.removed ? <s>{w.text}</s> : w.text}</td><td>{w.name}</td><td>{w.username}</td><td>{time(w.at)}</td>
                          <td><button type="button" className="sv-btn" disabled={saving} aria-label={`${w.removed ? 'Put back' : 'Take down'} the wish from ${w.name}`} onClick={() => save(`/wishes/${w.id}`, { removed: !w.removed }, w.removed ? 'The wish is back.' : 'The wish is taken down.')}>{w.removed ? 'Put back' : 'Take down'}</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="sv-muted">None yet. They show straight away, so look here now and then once it is on.</p>}
            </div>
          </li>
        </ul>
      )}
    </section>
  );
}
