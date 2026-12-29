import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { huntTime } from '../lib/hunt';

// Admin: the Lost Commit hunt (/hunt). Upload the clues, turn it on, and see who
// finished. The clue file is never part of the public code.
export default function AdminHunt() {
  const [data, setData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', error: false });
  const file = useRef(null);

  useEffect(() => {
    apiRequest('/hunt/admin').then(setData).catch((e) => setMsg({ text: e.message, error: true }));
  }, []);

  const save = async (body, done) => {
    setSaving(true);
    setMsg({ text: '', error: false });
    try {
      setData(await apiRequest('/hunt/admin', { method: 'PUT', body: JSON.stringify(body) }));
      setMsg({ text: done, error: false });
    } catch (e) {
      setMsg({ text: e.message, error: true });
    } finally {
      setSaving(false);
    }
  };

  const upload = async (e) => {
    const picked = e.target.files[0];
    e.target.value = '';
    if (!picked) return;
    let clues;
    try {
      clues = JSON.parse(await picked.text());
    } catch {
      setMsg({ text: 'That file isn’t a clue file (JSON).', error: true });
      return;
    }
    await save({ clues }, 'Clues saved. Try them with Preview before you turn the hunt on.');
  };

  const ready = data?.clues.length > 0;
  return (
    <section aria-labelledby="ny-hunt">
      <h2 id="ny-hunt" className="ny-heading">The Lost Commit</h2>
      <p className="sv-muted">Treasure hunt, 1 to 10 January. A clue opens at 7 PM each evening from 1 to 5 January, and every member gets a notification.</p>
      {msg.text && <p className={`sv-msg ${msg.error ? 'is-error' : ''}`} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
      {data && (
        <ul className="ny-list">
          <li className={`sv-card ${data.enabled ? 'is-live' : ''}`}>
            <span className="sv-icon" aria-hidden="true"><i className="bi bi-search" /></span>
            <div className="sv-main">
              <div className="sv-title"><h2>Treasure hunt</h2><span className={`sv-pill ${data.enabled ? 'on' : ''}`}>{data.enabled ? 'On' : 'Off'}</span></div>
              <p className="sv-muted">{ready ? `Shows the hunt at /hunt. ${data.players} ${data.players === 1 ? 'member has' : 'members have'} found a clue so far.` : 'Upload the clue file first.'}</p>
            </div>
            <div className="sv-toggle">
              <label htmlFor="ny-hunt-on">{data.enabled ? 'On' : 'Off'}</label>
              <input id="ny-hunt-on" type="checkbox" role="switch" className="sv-switch" checked={data.enabled} disabled={saving || !ready} onChange={() => save({ enabled: !data.enabled }, data.enabled ? 'The hunt is hidden.' : 'The hunt is on. Clues open by themselves at 7 PM.')} />
            </div>
          </li>
          <li className="sv-card">
            <span className="sv-icon" aria-hidden="true"><i className="bi bi-file-earmark-lock" /></span>
            <div className="sv-main">
              <div className="sv-title"><h2>Clues</h2></div>
              <p className="sv-muted">Keep the clue file private. It holds every answer.</p>
              {ready && (
                <div className="ny-table">
                  <table>
                    <thead><tr><th>Clue</th><th>Hides on</th><th>Opens</th><th>Your answer</th><th>Solved</th></tr></thead>
                    <tbody>
                      {data.clues.map((c) => (
                        <tr key={c.day}><td>{c.day}. {c.title}</td><td>{c.page}</td><td>{huntTime(c.opensAt)}</td><td>{c.answer}</td><td>{c.solvedBy}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="ny-row">
                <button type="button" className="sv-btn" disabled={saving} onClick={() => file.current.click()}>{ready ? 'Replace clues' : 'Upload clues'}</button>
                <input ref={file} type="file" accept=".json,application/json" hidden onChange={upload} aria-label="Clue file" />
                {ready && <Link className="sv-btn" to="/hunt?preview=1">Preview every clue</Link>}
              </div>
              {ready && <p className="sv-muted">“Your answer” is for the numbers you see in the preview. Every member gets different ones.</p>}
            </div>
          </li>
          <li className="sv-card">
            <span className="sv-icon" aria-hidden="true"><i className="bi bi-award" /></span>
            <div className="sv-main">
              <div className="sv-title"><h2>Finished</h2></div>
              {data.finished.length ? (
                <div className="ny-table">
                  <table>
                    <thead><tr><th>Place</th><th>Name</th><th>Username</th><th>Time</th><th>Certificate</th></tr></thead>
                    <tbody>
                      {data.finished.map((f) => (
                        <tr key={`${f.username}${f.at}`}><td>{f.place || 'Team'}</td><td>{f.name}</td><td>{f.username}</td><td>{huntTime(f.at)}</td><td>{f.certificate && <Link to={`/certificate/${f.certificate}`}>Open</Link>}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="sv-muted">Nobody yet. Places 1 to 3 get the medals, places 1 to 10 a certificate.</p>}
              <div className="ny-row"><Link className="sv-btn" to="/certificate/sample">See the certificate and medals</Link></div>
              <p className="sv-muted">Leave the hunt on after 10 January, so winners can still find their certificate from the hunt page.</p>
            </div>
          </li>
        </ul>
      )}
    </section>
  );
}
