import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { certificatePath } from '../lib/certificateLink';

const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;

// Admin: issue certificates to everyone marked present, correct a name, or
// withdraw one.
export default function AdminCertificates({ eventId, data, onChange }) {
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState({ text: '', error: false });
  const [editing, setEditing] = useState(null); // { code, name }

  const send = async (path, method, body, done) => {
    setBusy(true);
    setMsg({ text: '', error: false });
    try {
      const next = await apiRequest(path, { method, body: JSON.stringify(body) });
      if (next.certificates) onChange(next);
      setMsg({ text: done(next), error: false });
      return true;
    } catch (e) {
      setMsg({ text: e.message, error: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const issue = () => {
    setSure(false);
    send(`/events/admin/${eventId}/certificates`, 'POST', {}, (r) => (r.issued ? `Issued to ${people(r.issued)}. They have been told.` : 'Everyone already has one.'));
  };
  const change = (code, body, done) => send(`/events/admin/certificates/${code}`, 'PATCH', body, () => done);
  const rename = async (event) => {
    event.preventDefault();
    if (await change(editing.code, { name: editing.name }, 'Name corrected.')) setEditing(null);
  };

  return (
    <section className="aea-part" aria-labelledby="aea-certificates">
      <h2 id="aea-certificates">Certificates</h2>
      {!data.over && <p className="sv-muted">You can issue certificates once the event is over.</p>}
      {data.over && data.waiting === 0 && <p className="sv-muted">{data.attended ? 'Everyone marked present has a certificate.' : 'Nobody is marked present yet. Mark attendance first.'}</p>}
      {data.over && data.waiting > 0 && !sure && (
        <>
          <p className="sv-muted">{people(data.waiting)} marked present {data.waiting === 1 ? 'has' : 'have'} no certificate yet. Check the attendance list and names first.</p>
          <button type="button" className="aea-main" disabled={busy} onClick={() => setSure(true)}>Issue certificates</button>
        </>
      )}
      {data.over && data.waiting > 0 && sure && (
        <div className="aea-sure" role="group" aria-label="Confirm">
          <p>Give {people(data.waiting)} a certificate and notify them?</p>
          <button type="button" className="aea-main" disabled={busy} onClick={issue}>Yes, issue {data.waiting}</button>
          <button type="button" className="sv-btn" onClick={() => setSure(false)}>Not yet</button>
        </div>
      )}
      {msg.text && <p className={`sv-msg ${msg.error ? 'is-error' : ''}`} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}

      {data.certificates.length > 0 && (
        <ul className="aea-list">
          {data.certificates.map((c) => (
            <li key={c.code} className={c.withdrawn ? 'is-off' : ''}>
              {editing?.code === c.code ? (
                <form onSubmit={rename}>
                  <label htmlFor="aea-name">Name on the certificate</label>
                  <input id="aea-name" value={editing.name} maxLength={100} required onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                  <button type="submit" className="sv-btn" disabled={busy}>Save</button>
                  <button type="button" className="sv-btn" onClick={() => setEditing(null)}>Cancel</button>
                </form>
              ) : (
                <>
                  <div>
                    <strong>{c.name}</strong>
                    <span className="sv-muted">
                      {c.withdrawn ? 'Withdrawn' : <Link to={certificatePath(c.code)}>{c.code}</Link>}
                      {!c.attended && !c.withdrawn && ' · now marked absent'}
                    </span>
                  </div>
                  <button type="button" className="sv-btn" disabled={busy} onClick={() => setEditing({ code: c.code, name: c.name })} aria-label={`Correct the name of ${c.name}`}>Correct name</button>
                  <button
                    type="button"
                    className="sv-btn"
                    disabled={busy}
                    aria-label={`${c.withdrawn ? 'Give back' : 'Withdraw'} the certificate of ${c.name}`}
                    onClick={() => change(c.code, { withdrawn: !c.withdrawn }, c.withdrawn ? 'The certificate is valid again.' : 'Withdrawn. Its link now says it is no longer valid.')}
                  >
                    {c.withdrawn ? 'Give back' : 'Withdraw'}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
