import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { MY_STATUS, typeOf } from '../lib/buildChallenges';
import '../css/Projects.css';

const formatDate = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

// One reviewed attempt: score, per-criterion marks and feedback.
function Review({ attempt, rubric }) {
  const passed = attempt.status === 'passed';
  return (
    <div className={`bc-review ${passed ? 'pass' : 'returned'}`}>
      <div className="bc-review-head">
        <strong>
          {passed ? <><i className="bi bi-check-circle-fill" aria-hidden="true" /> Passed</> : <><i className="bi bi-arrow-repeat" aria-hidden="true" /> Returned</>}
          {' '}· attempt {attempt.attempt}
        </strong>
        <span>{attempt.score} / {attempt.maxScore} points{attempt.xp ? ` · +${attempt.xp} XP` : ''}</span>
      </div>
      {attempt.feedback && <p className="bc-feedback">{attempt.feedback}</p>}
      {attempt.scores?.length === rubric.length && (
        <ul className="bc-marks">
          {rubric.map((r, i) => (
            <li key={r.criterion}>
              <span>{r.criterion}</span>
              <b>{attempt.scores[i].points}/{r.points}</b>
              {attempt.scores[i].comment && <small>{attempt.scores[i].comment}</small>}
            </li>
          ))}
        </ul>
      )}
      <small className="ph-muted">Reviewed {formatDate(attempt.reviewedAt)} · <a href={attempt.repoUrl} target="_blank" rel="noopener noreferrer">repo</a></small>
    </div>
  );
}

export default function BuildChallenge() {
  const { slug } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ repoUrl: '', demoUrl: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(() => apiRequest(`/projects/challenges/${slug}`)
    .then((r) => { setData(r); setError(''); })
    .catch((e) => setError(e.message)), [slug]);

  useEffect(() => {
    load();
  }, [load, user]);

  const start = async () => {
    setBusy(true);
    try {
      await apiRequest(`/projects/challenges/${slug}/start`, { method: 'POST' });
      await load();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await apiRequest(`/projects/challenges/${slug}/submit`, { method: 'POST', body: JSON.stringify(form) });
      setMessage('Submitted! A reviewer will score it against the rubric. You\'ll get a notification when it\'s reviewed.');
      await load();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <>
        <Navbar />
        <main className="ph-page"><div className="container ph-empty"><h3>{error}</h3><Link to="/projects?tab=challenges">← Challenges</Link></div></main>
        <Footer />
      </>
    );
  }
  if (!data) return (<><Navbar /><main className="ph-page"><div className="container"><div className="ph-card ph-skeleton" style={{ height: 320 }} /></div></main></>);

  const c = data.challenge;
  const type = typeOf(c.type);
  const status = c.my?.status || 'new';
  const latest = data.attempts[0];
  const reviewed = data.attempts.filter((a) => a.status === 'passed' || a.status === 'returned');
  const canSubmit = user && (status === 'new' || status === 'started' || status === 'returned' || status === 'passed');

  return (
    <>
      <Navbar />
      <main className="ph-page gp-page bc-page">
        <header className="pd-hero">
          <div className="container">
            <Link to="/projects?tab=challenges" className="pd-back"><i className="bi bi-arrow-left" aria-hidden="true" /> Challenges</Link>
            <div className="ph-chips">
              <span className="ph-chip on-dark"><i className={`bi ${type.icon}`} aria-hidden="true" /> {type.label}</span>
              <span className="ph-chip on-dark">{c.difficulty}</span>
              <span className="ph-chip on-dark"><i className="bi bi-clock" aria-hidden="true" /> {c.minutes} min</span>
              <span className="ph-chip on-dark"><i className="bi bi-gem" aria-hidden="true" /> {c.xp} XP</span>
            </div>
            <h1>{c.title}</h1>
            <p>{c.summary}</p>
            <p className="bc-hero-meta">
              {c.languages.length > 0 && <>Languages: {c.languages.join(', ')} · </>}
              {c.passedBy} student{c.passedBy === 1 ? '' : 's'} passed
              {status !== 'new' && <> · <span className={`bc-status on-dark tone-${MY_STATUS[status].tone}`}>{MY_STATUS[status].label}</span></>}
            </p>
            {status === 'new' && (
              <div className="pd-hero-actions">
                {user
                  ? <button type="button" className="btn btn-gold" disabled={busy} onClick={start}><i className="bi bi-play-fill" aria-hidden="true" /> Start challenge</button>
                  : <Link to="/login" state={{ from: location.pathname }} className="btn btn-gold">Sign in to start</Link>}
              </div>
            )}
          </div>
        </header>

        <div className="container pd-layout">
          <div className="pd-main">
            <section className="pd-block">
              <h2>The brief</h2>
              <p className="pd-text">{c.brief}</p>
            </section>
            {c.requirements.length > 0 && (
              <section className="pd-block">
                <h2>Requirements</h2>
                <ul className="pd-list">{c.requirements.map((r) => <li key={r}>{r}</li>)}</ul>
              </section>
            )}
            {c.acceptance.length > 0 && (
              <section className="pd-block">
                <h2>Acceptance criteria</h2>
                <ul className="pd-list bc-checks">{c.acceptance.map((r) => <li key={r}><i className="bi bi-check2-square" aria-hidden="true" /> {r}</li>)}</ul>
              </section>
            )}
            <section className="pd-block">
              <h2>How it&apos;s graded</h2>
              <p className="ph-muted">A reviewer scores your repo on each item below. You need <b>{c.passScore} of {c.maxScore}</b> points to pass.</p>
              <table className="bc-rubric">
                <thead><tr><th>Criterion</th><th>Points</th></tr></thead>
                <tbody>
                  {c.rubric.map((r) => <tr key={r.criterion}><td>{r.criterion}</td><td>{r.points}</td></tr>)}
                  <tr className="bc-total"><td>Total</td><td>{c.maxScore}</td></tr>
                </tbody>
              </table>
            </section>
            {c.hints.length > 0 && (
              <section className="pd-block">
                <h2>Hints</h2>
                {c.hints.map((h, i) => (
                  <details key={h} className="bc-hint">
                    <summary>Hint {i + 1}</summary>
                    <p>{h}</p>
                  </details>
                ))}
              </section>
            )}
            {reviewed.length > 0 && (
              <section className="pd-block">
                <h2>Your reviews</h2>
                {reviewed.map((a) => <Review key={a.id} attempt={a} rubric={c.rubric} />)}
              </section>
            )}
            {data.solutions.length > 0 && (
              <section className="pd-block">
                <h2>Other passing solutions</h2>
                <p className="ph-muted">Shown because you&apos;ve passed. Compare approaches and learn from them.</p>
                <ul className="pd-list">
                  {data.solutions.map((s) => (
                    <li key={s.repoUrl}><a href={s.repoUrl} target="_blank" rel="noopener noreferrer">{s.name}</a> · {s.score}/{s.maxScore}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="pd-side">
            {c.starterRepo ? (
              <section className="pd-block">
                <h2><i className="bi bi-github" aria-hidden="true" /> Starter code</h2>
                <a className="ph-btn wide" href={c.starterRepo} target="_blank" rel="noopener noreferrer">Open starter repo</a>
              </section>
            ) : (
              <section className="pd-block">
                <h2><i className="bi bi-github" aria-hidden="true" /> Starter code</h2>
                <p className="ph-muted">No starter repo for this one: create your own repository and follow the brief.</p>
              </section>
            )}

            <section className="pd-block">
              <h2>Submit</h2>
              {!user && <p className="ph-muted"><Link to="/login" state={{ from: location.pathname }}>Sign in</Link> to start and submit.</p>}
              {user && status === 'submitted' && (
                <p className="bc-waiting">
                  <i className="bi bi-hourglass-split" aria-hidden="true" /> Attempt {latest.attempt} is with a reviewer
                  (submitted {formatDate(latest.submittedAt)}). You&apos;ll be notified when it&apos;s reviewed.
                </p>
              )}
              {canSubmit && (
                <form onSubmit={submit} className="bc-form">
                  {status === 'passed' && <p className="ph-muted">You&apos;ve passed. You can submit an improved version for feedback (no extra XP).</p>}
                  {status === 'returned' && <p className="ph-muted">Fix what the reviewer pointed out, push, and submit again.</p>}
                  <label>GitHub repository
                    <input type="url" required placeholder="https://github.com/you/project" value={form.repoUrl} onChange={(e) => setForm({ ...form, repoUrl: e.target.value })} />
                  </label>
                  <label>Live demo <small>(optional)</small>
                    <input type="url" placeholder="https://…" value={form.demoUrl} onChange={(e) => setForm({ ...form, demoUrl: e.target.value })} />
                  </label>
                  <label>Notes for the reviewer <small>(optional)</small>
                    <textarea rows={3} maxLength={2000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="How to run it, what you'd improve…" />
                  </label>
                  <button type="submit" className="btn btn-gold wide" disabled={busy}><i className="bi bi-send" aria-hidden="true" /> {busy ? 'Submitting…' : 'Submit for review'}</button>
                </form>
              )}
              {message && <p className="bc-message" role="status">{message}</p>}
            </section>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}
