import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { apiRequest } from '../lib/api';
import { KINDS, MAX_ROUNDS, RESULTS } from '../lib/interviews';
import { useSeo } from '../lib/seo';
import '../css/Recruitments.css';
import '../css/Interviews.css';

const DRAFT = 'codesphere-interview-draft';
const thisYear = new Date().getFullYear();
const blank = { company: '', role: '', kind: 'placement', year: String(thisYear), result: 'selected', rounds: [{ name: '', about: '' }], questions: '', tips: '', anonymous: false };

function savedDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT));
    return Array.isArray(draft?.rounds) ? { ...blank, ...draft } : blank;
  } catch {
    return blank;
  }
}

function saveDraft(form) {
  try {
    if (form) localStorage.setItem(DRAFT, JSON.stringify(form));
    else localStorage.removeItem(DRAFT);
  } catch { /* Storage is off: the form still works. */ }
}

function Editor({ id, start, published }) {
  const navigate = useNavigate();
  const [form, setForm] = useState(start);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (next) => {
    const value = { ...form, ...next };
    setForm(value);
    if (!id) saveDraft(value);
  };
  const field = (name) => ({ value: form[name], onChange: (e) => change({ [name]: e.target.value }) });
  const setRound = (at, next) => change({ rounds: form.rounds.map((r, i) => (i === at ? { ...r, ...next } : r)) });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await apiRequest(id ? `/interviews/${id}` : '/interviews', { method: id ? 'PUT' : 'POST', body: JSON.stringify({ ...form, year: Number(form.year) }) });
      if (!id) saveDraft(null);
      navigate(`/interviews/${r.id}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      {published && <p className="rec-callout warn">This one is published. If you change it, readers can’t see it until an admin approves it again.</p>}
      <fieldset className="rec-fieldset">
        <legend>The interview</legend>
        <div className="rec-grid-2">
          <label>Company<input {...field('company')} required minLength={2} maxLength={80} /></label>
          <label>Role<input {...field('role')} required minLength={2} maxLength={80} placeholder="Software Engineer" /></label>
          <label>Type<select {...field('kind')}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Year<input type="number" {...field('year')} required min={2000} max={thisYear + 1} /></label>
          <label className="wide">How did it go?<select {...field('result')}>{Object.entries(RESULTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
      </fieldset>

      <fieldset className="rec-fieldset">
        <legend>Rounds</legend>
        {form.rounds.map((r, i) => (
          <div key={i} className="iv-round">
            <div className="iv-round-head">
              <label>Round {i + 1}<input value={r.name} onChange={(e) => setRound(i, { name: e.target.value })} required maxLength={60} placeholder="Technical interview" /></label>
              {form.rounds.length > 1 && <button type="button" className="rec-icon-btn" aria-label={`Remove round ${i + 1}`} onClick={() => change({ rounds: form.rounds.filter((_, at) => at !== i) })}><i className="bi bi-trash" aria-hidden="true" /></button>}
            </div>
            <label>What happened<textarea rows={4} value={r.about} onChange={(e) => setRound(i, { about: e.target.value })} required maxLength={3000} placeholder="How long it was, what it covered, how hard it felt" /></label>
          </div>
        ))}
        {form.rounds.length < MAX_ROUNDS && <div><button type="button" className="rec-btn" onClick={() => change({ rounds: [...form.rounds, { name: '', about: '' }] })}><i className="bi bi-plus-lg" aria-hidden="true" /> Add a round</button></div>}
      </fieldset>

      <fieldset className="rec-fieldset">
        <legend>For the next student</legend>
        <label>Questions you were asked (optional)<textarea rows={6} {...field('questions')} maxLength={6000} placeholder="One on each line" /></label>
        <label>Tips (optional)<textarea rows={4} {...field('tips')} maxLength={3000} /></label>
        <label className="rec-check">
          <input type="checkbox" checked={form.anonymous} onChange={(e) => change({ anonymous: e.target.checked })} />
          <span><strong>Hide my name from readers</strong><small>Admins can still see who wrote it.</small></span>
        </label>
      </fieldset>

      <p className="rec-muted mt-3">Leave out interviewers’ names and anything the company asked you to keep private. An admin reads it before it’s published.</p>
      {error && <p className="rec-error" role="alert">{error}</p>}
      <div className="rec-form-actions">
        <button type="submit" className="rec-btn rec-btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send for approval'}</button>
        <Link to={id ? `/interviews/${id}` : '/interviews'} className="rec-btn">Cancel</Link>
      </div>
    </form>
  );
}

// Write or change an interview experience. A new one is kept on this device until it's sent.
export default function InterviewEditor() {
  const { id } = useParams();
  useSeo({ title: id ? 'Edit your interview experience' : 'Write your interview experience', path: '/interviews/new', noindex: true });
  const [loaded, setLoaded] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    apiRequest(`/interviews/${id}`)
      .then(({ experience: x }) => {
        if (cancelled) return;
        if (!x.mine) setError('Only the person who wrote this can change it.');
        else setLoaded(x);
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const start = loaded && Object.fromEntries(Object.keys(blank).map((k) => [k, k === 'year' ? String(loaded.year) : loaded[k]]));

  return (
    <>
      <Navbar />
      <main className="rec-page">
        <div className="container rec-body rec-editor">
          <Link to="/interviews" className="rec-back"><i className="bi bi-arrow-left" aria-hidden="true" /> Interview experiences</Link>
          <h1>{id ? 'Edit your interview experience' : 'Write your interview experience'}</h1>
          {error && <p className="rec-error" role="alert">{error}</p>}
          {loaded?.note && <p className="rec-callout warn"><strong>An admin asked for a change:</strong> {loaded.note}</p>}
          {!id && <Editor start={savedDraft()} />}
          {id && start && <Editor key={id} id={id} start={start} published={loaded.status === 'published'} />}
          {id && !loaded && !error && <p className="rec-muted">Loading…</p>}
        </div>
      </main>
      <Footer />
    </>
  );
}
