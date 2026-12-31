import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { apiRequest } from '../lib/api';
import { formatDay } from '../lib/recruitments';
import '../css/Recruitments.css';

const TABS = [['waiting', 'Waiting'], ['suspicious', 'Suspicious'], ['fine', 'Fine']];
const SECTIONS = { aptitude: 'Aptitude', reverse: 'Reverse Coding' };
const names = (sections) => sections.map((key) => SECTIONS[key]).join(' and ');
const EMPTY = { waiting: 'Nothing is waiting', suspicious: 'No suspicious days', fine: 'Nothing here yet' };

const time = (seconds) => {
  if (seconds < 90) return `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 90) return `${minutes} minutes`;
  return `${Math.round(minutes / 6) / 10} hours`;
};
const WHAT = {
  quick: () => 'Practice, very fast answers',
  pace: () => 'Practice, the whole day',
  test: (f) => `Mock test${f.title ? `: ${f.title}` : ''}`,
  daily: () => 'Daily challenge',
  code: () => 'Reverse Coding',
};

function Flag({ f }) {
  return (
    <div className="mt-2">
      <p><strong>{WHAT[f.kind](f)}</strong></p>
      <p>{f.kind === 'code' ? `${f.answers} puzzles solved` : `${f.right} of ${f.answers} right`} in {time(f.took)}. The expected time is {time(f.expected)}.</p>
      {f.samples?.length > 0 && (
        <details>
          <summary>See the fastest ones</summary>
          <ul className="mb-0">
            {f.samples.map((s, i) => <li key={i}>{s.question}: {s.took} s, expected {s.expected} s</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

function Item({ x, onDecide }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const decide = async (outcome) => {
    setBusy(true);
    await onDecide(x, outcome, note);
    setBusy(false);
  };
  const noteId = `fa-note-${x.user.id}-${x.day}`;
  const waiting = x.status === 'waiting';
  return (
    <article className="rec-admin-row">
      <div className="rec-admin-main">
        <h2>{x.user.username ? <Link to={`/user/${x.user.username}`}>{x.user.name}</Link> : x.user.name}</h2>
        <p className="rec-muted">{formatDay(x.day)}{x.user.year && `, ${x.user.year}`}</p>
        {x.flags.map((f, i) => <Flag key={i} f={f} />)}
      </div>
      <div className="rec-admin-review">
        {x.review && (
          <p className="rec-muted m-0">
            {x.review.by || 'An admin'} marked this day as {x.review.outcome} on {formatDay(x.review.at)}.
            {x.review.removed.length > 0 && ` Their ${names(x.review.removed)} XP from this day doesn’t count.`}
            {waiting && ' More fast answers came in after that.'}
            {x.review.note && ` Note: ${x.review.note}`}
          </p>
        )}
        {waiting ? (
          <>
            <label htmlFor={noteId} className="rec-label">Note for other admins (optional)</label>
            <textarea id={noteId} rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="rec-btn" disabled={busy} onClick={() => decide('fine')}>Looks fine</button>
            <button type="button" className="rec-btn danger" disabled={busy} onClick={() => decide('suspicious')}>Suspicious, remove the day’s {names(x.sections)} XP</button>
          </>
        ) : <button type="button" className="rec-btn" disabled={busy} onClick={() => decide('')}>{x.review?.removed.length ? 'Undo and give the XP back' : 'Undo, check it again'}</button>}
      </div>
    </article>
  );
}

// Admin: days on which a member's right answers came in faster than anyone could read the questions.
export default function AdminFastAnswers() {
  const [tab, setTab] = useState('waiting');
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState({ text: '', error: false });

  const load = useCallback((n) => apiRequest(`/fast-answers?days=${n}`).then(setData), []);

  useEffect(() => {
    load(days).catch((e) => setMsg({ text: e.message, error: true }));
  }, [days, load]);

  const decide = async (x, outcome, note) => {
    try {
      await apiRequest(`/fast-answers/${x.user.id}/${x.day}`, { method: 'PUT', body: JSON.stringify({ outcome, note }) });
      setMsg({ text: outcome ? `${x.user.name}, ${formatDay(x.day)}: marked as ${outcome}.${outcome === 'suspicious' ? ` The day’s ${names(x.sections)} XP no longer counts. The weekly board and the race can take 2 minutes to change.` : ''}` : `${x.user.name}, ${formatDay(x.day)}: undone.${x.review?.removed.length ? ' The XP counts again.' : ''}`, error: false });
    } catch (e) {
      setMsg({ text: e.message, error: true });
    }
    await load(days).catch(() => {});
  };

  const current = data?.days === days ? data : null;
  const shown = current?.items.filter((x) => x.status === tab);

  return (
    <>
      <Navbar />
      <main className="rec-page rec-admin">
        <div className="container">
          <header className="rec-admin-head">
            <div>
              <h1>Fast answers</h1>
              <p className="rec-muted">Members whose right answers came in much faster than expected. This is a reason to look, not proof: someone who solves a few questions first and submits them together can show up here too. Marking a day as suspicious removes that day’s XP in the flagged section only, and undo gives it back. The member gets a notification both times, without your name or note.</p>
            </div>
            <label className="rec-label">Show{' '}
              <select className="form-select" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {[7, 30, 90].map((n) => <option key={n} value={n}>Last {n} days</option>)}
              </select>
            </label>
          </header>
          <div className="rec-seg" role="group" aria-label="Show">
            {TABS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={tab === value} className={tab === value ? 'on' : ''} onClick={() => { setTab(value); setMsg({ text: '', error: false }); }}>
                {label}{value === 'waiting' && current?.waiting > 0 && <b>{current.waiting}</b>}
              </button>
            ))}
          </div>
          {msg.text && <p className={msg.error ? 'rec-error' : 'rec-ok'} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
          {tab === 'suspicious' && shown?.length > 0 && <p className="rec-muted mt-3 mb-0">Every suspicious day is listed, however old.</p>}
          {!shown && !msg.error && <p className="rec-muted mt-3">Loading…</p>}
          {shown?.length === 0 && <div className="rec-empty mt-3"><h2>{EMPTY[tab]}</h2></div>}
          {shown?.map((x) => <Item key={`${x.user.id}-${x.day}`} x={x} onDecide={decide} />)}
        </div>
      </main>
    </>
  );
}
