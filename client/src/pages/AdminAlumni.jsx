import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { apiRequest } from '../lib/api';
import { formatDay } from '../lib/recruitments';
import '../css/Recruitments.css';

const TABS = [['pending', 'Waiting'], ['confirmed', 'Confirmed'], ['declined', 'Declined']];
const EMPTY = { pending: 'Nobody is waiting', confirmed: 'Nobody is confirmed yet', declined: 'Nobody was declined' };

function Item({ x, onDecide }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const decide = async (status) => {
    setBusy(true);
    await onDecide(x, status, reason);
    setBusy(false);
  };
  const id = `al-reason-${x.id}`;
  return (
    <article className="rec-admin-row">
      <div className="rec-admin-main">
        <h2>{x.user.username ? <Link to={`/user/${x.user.username}`}>{x.user.name}</Link> : x.user.name}</h2>
        <p className="rec-muted">Graduated in {x.graduationYear}{x.user.department && `, ${x.user.department}`}. {x.user.college}</p>
        <p className="rec-muted">{x.user.email}. Account since {formatDay(x.user.joinedAt)}, asked on {formatDay(x.askedAt)}.</p>
        <p><strong>How they were part of the club:</strong> {x.about}</p>
        {x.status !== 'pending' && <p className="rec-muted">{x.status === 'confirmed' ? 'Confirmed' : 'Declined'} by {x.decidedBy || 'an admin'} on {formatDay(x.decidedAt)}.{x.reason && ` Reason: ${x.reason}`}</p>}
      </div>
      {x.status !== 'declined' && (
        <div className="rec-admin-review">
          {x.status === 'pending' && <button type="button" className="rec-btn rec-btn-primary" disabled={busy} onClick={() => decide('confirmed')}>Confirm</button>}
          <label htmlFor={id} className="rec-label">{x.status === 'pending' ? 'To decline, say why. They see this.' : 'To take them off the page, say why. They see this.'}</label>
          <textarea id={id} rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          <button type="button" className="rec-btn danger" disabled={busy || !reason.trim()} onClick={() => decide('declined')}>{x.status === 'pending' ? 'Decline' : 'Take off the page'}</button>
        </div>
      )}
    </article>
  );
}

// Admin: confirm who really was a member of the club before they become alumni.
export default function AdminAlumni() {
  const [tab, setTab] = useState('pending');
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState({ text: '', error: false });

  const load = useCallback((status) => apiRequest(`/alumni/admin?status=${status}`).then((r) => setData({ ...r, tab: status })), []);
  useEffect(() => {
    load(tab).catch((e) => setMsg({ text: e.message, error: true }));
  }, [tab, load]);

  const decide = async (x, status, reason) => {
    try {
      await apiRequest(`/alumni/admin/${x.id}`, { method: 'PATCH', body: JSON.stringify({ status, reason, edits: x.edits }) });
      setMsg({ text: status === 'confirmed' ? `${x.user.name} is on the alumni page.` : `${x.user.name} was told why.`, error: false });
    } catch (e) {
      setMsg({ text: e.message, error: true });
    }
    await load(tab).catch(() => {});
  };
  const shown = data?.tab === tab ? data.requests : null;

  return (
    <>
      <Navbar />
      <main className="rec-page rec-admin">
        <div className="container">
          <header className="rec-admin-head">
            <div>
              <h1>Alumni</h1>
              <p className="rec-muted">Check that each person really was a member. Once confirmed, they’re labelled Alumni across the site and leave the student leaderboards. Their points and badges stay.</p>
            </div>
          </header>
          <div className="rec-seg" role="group" aria-label="Show">
            {TABS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={tab === value} className={tab === value ? 'on' : ''} onClick={() => { setTab(value); setMsg({ text: '', error: false }); }}>
                {label}{value === 'pending' && data?.waiting > 0 && <b>{data.waiting}</b>}
              </button>
            ))}
          </div>
          {msg.text && <p className={msg.error ? 'rec-error' : 'rec-ok'} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
          {!shown && !msg.error && <p className="rec-muted mt-3">Loading…</p>}
          {shown?.length === 0 && <div className="rec-empty mt-3"><h2>{EMPTY[tab]}</h2></div>}
          {shown?.map((x) => <Item key={`${x.id}-${x.edits}-${x.status}`} x={x} onDecide={decide} />)}
        </div>
      </main>
    </>
  );
}
