import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';

const time = (date) => new Date(date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

// Admin: the snow builds members share (snowShare.js). Turn sharing off, or
// remove a build for everyone.
export default function AdminSnow() {
  const [data, setData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', error: false });

  useEffect(() => {
    apiRequest('/snow/admin').then(setData).catch((e) => setMsg({ text: e.message, error: true }));
  }, []);

  const run = async (work, done) => {
    setSaving(true);
    try {
      setData(await work());
      setMsg({ text: done, error: false });
    } catch (e) {
      setMsg({ text: e.message, error: true });
    } finally {
      setSaving(false);
    }
  };
  const toggle = () => run(
    () => apiRequest('/snow/admin', { method: 'PUT', body: JSON.stringify({ enabled: !data.enabled }) }),
    data.enabled ? 'Snow builds are hidden, and new ones aren’t saved.' : 'Members can see each other’s snow builds.',
  );
  const remove = (build) => run(async () => {
    // Already melted is as good as removed.
    await apiRequest(`/snow/${build.id}`, { method: 'DELETE' }).catch((e) => { if (e.status !== 404) throw e; });
    return apiRequest('/snow/admin');
  }, 'The build is removed.');

  return (
    <section aria-labelledby="sv-snow">
      <h2 id="sv-snow" className="ny-heading">Snow builds</h2>
      {msg.text && <p className={`sv-msg ${msg.error ? 'is-error' : ''}`} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
      {data && (
        <ul className="ny-list">
          <li className={`sv-card ${data.enabled ? 'is-live' : ''}`}>
            <span className="sv-icon" aria-hidden="true"><i className="bi bi-snow2" /></span>
            <div className="sv-main">
              <div className="sv-title"><h3 className="h5 mb-0">Shared snow builds</h3><span className={`sv-pill ${data.enabled ? 'on' : ''}`}>{data.enabled ? 'On' : 'Off'}</span></div>
              <p className="sv-muted">
                Snowmen, igloos and walls that members make in the Christmas and Winter versions, for everyone to see.
                Each one melts a week after its last change.
              </p>
            </div>
            <div className="sv-toggle">
              <label htmlFor="sv-snow-on">{data.enabled ? 'On' : 'Off'}</label>
              <input id="sv-snow-on" type="checkbox" role="switch" className="sv-switch" checked={data.enabled} disabled={saving} onChange={toggle} />
            </div>
          </li>
          <li className="sv-card">
            <span className="sv-icon" aria-hidden="true"><i className="bi bi-list-ul" /></span>
            <div className="sv-main">
              <div className="sv-title"><h3 className="h5 mb-0">On the pages now</h3></div>
              {data.builds.length ? (
                <div className="ny-table ny-wishes">
                  <table>
                    <thead><tr><th>Page</th><th>Built by</th><th>Helped by</th><th>Snowballs</th><th>Changed</th><th><span className="visually-hidden">Action</span></th></tr></thead>
                    <tbody>
                      {data.builds.map((b) => (
                        <tr key={b.id}>
                          <td><Link to={b.page}>{b.page}</Link></td>
                          <td>{b.username || b.name}</td>
                          <td>{b.helpers.join(', ') || '–'}</td>
                          <td>{b.balls}</td>
                          <td>{time(b.at)}</td>
                          <td><button type="button" className="sv-btn" disabled={saving} aria-label={`Remove the build by ${b.username || b.name} on ${b.page}`} onClick={() => remove(b)}>Remove</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="sv-muted">Nobody has built anything yet.</p>}
            </div>
          </li>
        </ul>
      )}
    </section>
  );
}
