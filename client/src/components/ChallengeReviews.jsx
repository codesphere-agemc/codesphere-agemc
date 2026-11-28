import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { timeAgo } from '../lib/time';
import { typeOf } from '../lib/buildChallenges';

const STATUSES = [['submitted', 'Waiting'], ['passed', 'Passed'], ['returned', 'Returned']];
const PASS_RATIO = 0.7;

// Score one submission against the challenge rubric.
function ReviewForm({ item, onDone }) {
  const { rubric } = item.challenge;
  const [scores, setScores] = useState(() => rubric.map(() => ({ points: '', comment: '' })));
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const max = rubric.reduce((s, r) => s + r.points, 0);
  const passMark = Math.ceil(max * PASS_RATIO);
  const total = scores.reduce((s, x) => s + (Number(x.points) || 0), 0);
  const complete = scores.every((x) => x.points !== '');

  const set = (i, patch) => setScores((list) => list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const send = async (decision) => {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/projects/challenges/admin/submissions/${item.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, feedback, scores: scores.map((x) => ({ points: Number(x.points), comment: x.comment })) }),
      });
      onDone(decision === 'pass' ? `Passed ${item.user.name} on "${item.challenge.title}".` : `Returned to ${item.user.name} with feedback.`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="bc-rform">
      <table className="bc-rubric">
        <thead><tr><th>Criterion</th><th>Points</th><th>Comment (optional)</th></tr></thead>
        <tbody>
          {rubric.map((r, i) => (
            <tr key={r.criterion}>
              <td>{r.criterion}</td>
              <td className="bc-pts">
                <input type="number" min={0} max={r.points} step="0.5" value={scores[i].points} onChange={(e) => set(i, { points: e.target.value })} aria-label={`Points for: ${r.criterion}`} />
                <span>/ {r.points}</span>
              </td>
              <td><input value={scores[i].comment} maxLength={500} onChange={(e) => set(i, { comment: e.target.value })} aria-label={`Comment for: ${r.criterion}`} /></td>
            </tr>
          ))}
          <tr className="bc-total"><td>Total</td><td>{total} / {max}</td><td>{total >= passMark ? 'Pass mark reached' : `Pass needs ${passMark}`}</td></tr>
        </tbody>
      </table>
      <label className="bc-flabel">Feedback for the student
        <textarea rows={3} value={feedback} maxLength={3000} onChange={(e) => setFeedback(e.target.value)} placeholder="What was good, what to improve. Required when returning." />
      </label>
      {error && <p className="bc-message bad">{error}</p>}
      <div className="bc-ractions">
        <button type="button" className="btn btn-gold" disabled={busy || !complete || total < passMark} onClick={() => send('pass')}>
          <i className="bi bi-check2-circle" aria-hidden="true" /> Pass{item.challenge.xp ? ` (+${item.challenge.xp} XP)` : ''}
        </button>
        <button type="button" className="ph-btn" disabled={busy || !complete || feedback.trim().length < 5} onClick={() => send('return')}>
          <i className="bi bi-arrow-repeat" aria-hidden="true" /> Return with feedback
        </button>
      </div>
    </div>
  );
}

export default function ChallengeReviews() {
  const [status, setStatus] = useState('submitted');
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/projects/challenges/admin/queue?status=${status}`)
      .then((r) => !cancelled && setData({ ...r, status }))
      .catch((e) => !cancelled && setMessage(e.message));
    return () => {
      cancelled = true;
    };
  }, [status, version]);

  const done = useCallback((msg) => {
    setMessage(msg);
    setOpen(null);
    setVersion((v) => v + 1);
  }, []);

  const current = data?.status === status ? data : null;

  return (
    <section className="bc-admin">
      <div className="bc-type-chips" role="tablist" aria-label="Submission status">
        {STATUSES.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={status === k} className={status === k ? 'active' : ''} onClick={() => { setStatus(k); setOpen(null); }}>
            {label}{k === 'submitted' && current?.pending ? ` (${current.pending})` : ''}
          </button>
        ))}
      </div>
      {message && <p className="host-ok" role="status">{message}</p>}
      {!current && <div className="host-skeleton" />}
      {current && current.items.length === 0 && (
        <div className="host-empty"><span aria-hidden="true">✅</span><h2>{status === 'submitted' ? 'Nothing waiting for review' : 'Nothing here yet'}</h2></div>
      )}
      {current?.items.map((item) => (
        <article key={item.id} className="bc-sub">
          <header>
            <div>
              <strong>{item.challenge.title}</strong>
              <span className="ph-muted"> · {typeOf(item.challenge.type).label} · {item.challenge.difficulty}</span>
              <p className="ph-muted">
                {item.user.name}{item.user.year ? ` (${item.user.year})` : ''} · attempt {item.attempt} · submitted {timeAgo(item.submittedAt)}
                {item.status !== 'submitted' && <> · <b>{item.score}/{item.maxScore}</b></>}
              </p>
            </div>
            <div className="bc-links">
              <a className="ph-btn" href={item.repoUrl} target="_blank" rel="noopener noreferrer"><i className="bi bi-github" aria-hidden="true" /> Repo</a>
              {item.demoUrl && <a className="ph-btn" href={item.demoUrl} target="_blank" rel="noopener noreferrer"><i className="bi bi-box-arrow-up-right" aria-hidden="true" /> Demo</a>}
              {item.status === 'submitted' && (
                <button type="button" className="btn btn-gold" onClick={() => setOpen(open === item.id ? null : item.id)}>{open === item.id ? 'Close' : 'Review'}</button>
              )}
            </div>
          </header>
          {item.notes && <p className="bc-feedback"><b>Student notes:</b> {item.notes}</p>}
          {item.feedback && item.status !== 'submitted' && <p className="bc-feedback"><b>Feedback:</b> {item.feedback}</p>}
          {open === item.id && (
            <>
              {item.challenge.acceptance?.length > 0 && (
                <details className="bc-hint" open>
                  <summary>Acceptance criteria to check</summary>
                  <ul className="pd-list">{item.challenge.acceptance.map((a) => <li key={a}>{a}</li>)}</ul>
                </details>
              )}
              <ReviewForm item={item} onDone={done} />
            </>
          )}
        </article>
      ))}
    </section>
  );
}
