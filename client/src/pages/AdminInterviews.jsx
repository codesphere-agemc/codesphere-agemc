import { useCallback, useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import { apiRequest } from '../lib/api';
import { KINDS, RESULTS } from '../lib/interviews';
import '../css/Recruitments.css';
import '../css/Interviews.css';

const TABS = [['pending', 'Waiting'], ['published', 'Published'], ['returned', 'Sent back']];

function Item({ x, onReview, onRemove }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const act = async (work) => {
    setBusy(true);
    await work();
    setBusy(false);
  };
  const noteId = `iv-note-${x.id}`;
  return (
    <article className="rec-admin-row">
      <div className="rec-admin-main">
        <h2>{x.company}: {x.role}</h2>
        <p className="rec-muted">{KINDS[x.kind]}, {x.year}. {RESULTS[x.result]}. Written by {x.author.name}{x.anonymous ? ' (hidden from readers)' : ''}.</p>
        <details className="iv-admin-text" open={x.status === 'pending'}>
          <summary>Read it</summary>
          {x.rounds.map((r, i) => <div key={i}><h3>Round {i + 1}: {r.name}</h3><p className="iv-text">{r.about}</p></div>)}
          {x.questions && <><h3>Questions asked</h3><p className="iv-text">{x.questions}</p></>}
          {x.tips && <><h3>Tips</h3><p className="iv-text">{x.tips}</p></>}
        </details>
        {x.status === 'returned' && <p className="rec-muted">You asked for: {x.note}</p>}
      </div>
      <div className="rec-admin-review">
        {x.status !== 'published' && <button type="button" className="rec-btn rec-btn-primary" disabled={busy} onClick={() => act(() => onReview(x, 'published', ''))}>Publish</button>}
        {x.status !== 'returned' && (
          <>
            <label htmlFor={noteId} className="rec-label">What should the writer change?</label>
            <textarea id={noteId} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="rec-btn" disabled={busy || !note.trim()} onClick={() => act(() => onReview(x, 'returned', note))}>{x.status === 'published' ? 'Take down and send back' : 'Send back'}</button>
          </>
        )}
        <button type="button" className="rec-btn danger" disabled={busy} onClick={() => act(() => onRemove(x))}>Delete</button>
      </div>
    </article>
  );
}

// Admin: read and approve interview experiences written by members.
export default function AdminInterviews() {
  const [tab, setTab] = useState('pending');
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState({ text: '', error: false });

  const load = useCallback((status) => apiRequest(`/interviews/admin?status=${status}`).then((r) => setData({ ...r, status })), []);

  useEffect(() => {
    load(tab).catch((e) => setMsg({ text: e.message, error: true }));
  }, [tab, load]);

  const run = async (path, options, done) => {
    try {
      await apiRequest(path, options);
      setMsg({ text: done, error: false });
    } catch (e) {
      setMsg({ text: e.message, error: true });
    }
    await load(tab).catch(() => {});
  };
  const review = (x, status, note) => run(`/interviews/admin/${x.id}`, { method: 'PATCH', body: JSON.stringify({ status, note, edits: x.edits }) }, status === 'published' ? `${x.company} is published.` : `${x.company} was sent back to the writer.`);
  const remove = async (x) => {
    if (window.confirm(`Delete the ${x.company} experience by ${x.author.name}? This can’t be undone.`)) await run(`/interviews/${x.id}`, { method: 'DELETE' }, `${x.company} was deleted.`);
  };

  const shown = data?.status === tab ? data.experiences : null;

  return (
    <>
      <Navbar />
      <main className="rec-page rec-admin">
        <div className="container">
          <header className="rec-admin-head">
            <div>
              <h1>Interview experiences</h1>
              <p className="rec-muted">Members write these. Nobody else can read one until you publish it.</p>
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
          {shown?.length === 0 && <div className="rec-empty mt-3"><h2>{tab === 'pending' ? 'Nothing is waiting' : 'Nothing here yet'}</h2></div>}
          {shown?.map((x) => <Item key={`${x.id}-${x.edits}`} x={x} onReview={review} onRemove={remove} />)}
        </div>
      </main>
    </>
  );
}
