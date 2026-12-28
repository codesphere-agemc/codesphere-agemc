import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { certificatePath } from '../lib/certificateLink';
import CertificateDesigner from './CertificateDesigner';

const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;

// Admin: design certificates, issue them to everyone marked present at an event
// or on a results board, correct a name or an award, or withdraw one.
export default function AdminCertificates({ base, changeAt, data, onChange }) {
  const contest = data.source === 'result';
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(''); // '', 'all' or 'winners'
  const [msg, setMsg] = useState({ text: '', error: false });
  const [editing, setEditing] = useState(null); // { code, name, award }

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
    setSure('');
    send(`${base}/certificates`, 'POST', { winnersOnly: sure === 'winners' }, (r) => (r.issued ? `Issued to ${people(r.issued)}. They have been told.` : 'Everyone already has one.'));
  };
  const change = (code, body, done) => send(`${changeAt}/${code}`, 'PATCH', body, () => done);
  const correct = async (event) => {
    event.preventDefault();
    if (await change(editing.code, { name: editing.name, award: editing.award }, 'Certificate corrected.')) setEditing(null);
  };

  const listed = contest ? 'on the results board' : 'marked present';
  const nobody = contest ? 'Nobody on the results board can get a certificate yet.' : 'Nobody is marked present yet. Mark attendance first.';
  const number = sure === 'winners' ? data.waitingWinners : data.waiting;
  const ready = data.over && data.waiting > 0;

  return (
    <>
      <CertificateDesigner base={base} data={data} onChange={onChange} />
      <section className="aea-part" aria-labelledby="aea-certificates">
        <h2 id="aea-certificates">Certificates</h2>
        {!data.over && <p className="sv-muted">You can issue certificates once {contest ? 'the results are published' : 'the event is over'}.</p>}
        {data.over && !ready && <p className="sv-muted">{data.attended ? `Everyone ${listed} has a certificate.` : nobody}</p>}
        {data.unlinked > 0 && (
          <p className="sv-muted">
            {data.unlinked === 1 ? '1 entry isn’t' : `${data.unlinked} entries aren’t`} linked to a CodeSphere account and can’t get a certificate. Add a username or email on the results board first.
          </p>
        )}
        {ready && !sure && (
          <>
            <p className="sv-muted">{people(data.waiting)} {listed} {data.waiting === 1 ? 'has' : 'have'} no certificate yet. Check the {contest ? 'results' : 'attendance list'} and names first.</p>
            <div className="aea-sure">
              <button type="button" className="aea-main" disabled={busy} onClick={() => setSure('all')}>{contest ? 'Issue to everyone' : 'Issue certificates'}</button>
              {data.waitingWinners > 0 && data.waitingWinners < data.waiting && (
                <button type="button" className="sv-btn" disabled={busy} onClick={() => setSure('winners')}>Only people with an award ({data.waitingWinners})</button>
              )}
            </div>
          </>
        )}
        {ready && sure && (
          <div className="aea-sure" role="group" aria-label="Confirm">
            <p>Give {people(number)} a certificate and notify them?</p>
            <button type="button" className="aea-main" disabled={busy} onClick={issue}>Yes, issue {number}</button>
            <button type="button" className="sv-btn" onClick={() => setSure('')}>Not yet</button>
          </div>
        )}
        {msg.text && <p className={`sv-msg ${msg.error ? 'is-error' : ''}`} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}

        {data.certificates.length > 0 && (
          <ul className="aea-list">
            {data.certificates.map((c) => (
              <li key={c.code} className={c.withdrawn ? 'is-off' : ''}>
                {editing?.code === c.code ? (
                  <form onSubmit={correct}>
                    <label htmlFor="aea-name">Name on the certificate</label>
                    <input id="aea-name" value={editing.name} maxLength={100} required onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                    <label htmlFor="aea-award">Award{contest ? '' : ' (leave empty for someone who attended)'}</label>
                    <input id="aea-award" value={editing.award} maxLength={80} placeholder={contest ? 'Participant' : 'Speaker, Volunteer…'} onChange={(e) => setEditing({ ...editing, award: e.target.value })} />
                    <button type="submit" className="sv-btn" disabled={busy}>Save</button>
                    <button type="button" className="sv-btn" onClick={() => setEditing(null)}>Cancel</button>
                  </form>
                ) : (
                  <>
                    <div>
                      <strong>{c.name}</strong>
                      {c.award && <span>{[c.award, c.team].filter(Boolean).join(', ')}</span>}
                      <span className="sv-muted">
                        {c.withdrawn ? 'Withdrawn' : <Link to={certificatePath(c.code)}>{c.code}</Link>}
                        {!c.attended && !c.withdrawn && (contest ? ' · no longer on the results board' : ' · now marked absent')}
                        {contest && c.awardNow && !c.withdrawn && ` · the results now say ${c.awardNow}`}
                      </span>
                    </div>
                    <button type="button" className="sv-btn" disabled={busy} onClick={() => setEditing({ code: c.code, name: c.name, award: c.award })} aria-label={`Correct the certificate of ${c.name}`}>Correct</button>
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
    </>
  );
}
