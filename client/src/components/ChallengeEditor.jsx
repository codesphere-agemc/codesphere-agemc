import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { CHALLENGE_TYPES, CHALLENGE_DIFFICULTIES, typeOf } from '../lib/buildChallenges';

const XP_BY_DIFFICULTY = { Easy: 40, Medium: 80, Hard: 120 };
const EMPTY = {
  title: '', slug: '', summary: '', type: 'implementation', difficulty: 'Easy', minutes: 60, xp: 40,
  topics: '', languages: '', brief: '', requirements: '', acceptance: '', hints: '', starterRepo: '',
  rubric: [{ criterion: '', points: 5 }], status: 'draft', order: 100,
};
const toLines = (v) => (Array.isArray(v) ? v.join('\n') : v || '');
const toForm = (c) => ({
  ...EMPTY,
  ...c,
  topics: (c.topics || []).join(', '),
  languages: (c.languages || []).join(', '),
  requirements: toLines(c.requirements),
  acceptance: toLines(c.acceptance),
  hints: toLines(c.hints),
  rubric: c.rubric?.length ? c.rubric : EMPTY.rubric,
});

// Create and edit Build Challenges (Admin → Project Hub → Challenges).
export default function ChallengeEditor() {
  const [items, setItems] = useState(null);
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiRequest('/projects/challenges/admin/challenges').then((r) => !cancelled && setItems(r.items)).catch((e) => !cancelled && setMessage(e.message));
    return () => {
      cancelled = true;
    };
  }, [version]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setRow = (i, patch) => set({ rubric: form.rubric.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const total = form ? form.rubric.reduce((s, r) => s + (Number(r.points) || 0), 0) : 0;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    const body = {
      ...form,
      minutes: Number(form.minutes),
      xp: Number(form.xp),
      order: Number(form.order),
      topics: form.topics.split(',').map((t) => t.trim()).filter(Boolean),
      languages: form.languages.split(',').map((t) => t.trim()).filter(Boolean),
      rubric: form.rubric.map((r) => ({ criterion: r.criterion, points: Number(r.points) })),
    };
    try {
      const r = form.id
        ? await apiRequest(`/projects/challenges/admin/challenges/${form.id}`, { method: 'PUT', body: JSON.stringify(body) })
        : await apiRequest('/projects/challenges/admin/challenges', { method: 'POST', body: JSON.stringify(body) });
      setMessage(`Saved "${r.challenge.title}" (${r.challenge.status}).`);
      setForm(null);
      setVersion((v) => v + 1);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c) => {
    if (!window.confirm(`Delete "${c.title}"? If students have attempted it, it will be archived instead.`)) return;
    try {
      const r = await apiRequest(`/projects/challenges/admin/challenges/${c.id}`, { method: 'DELETE' });
      setMessage(r.message || 'Deleted.');
      setVersion((v) => v + 1);
    } catch (err) {
      setMessage(err.message);
    }
  };

  if (form) {
    return (
      <form className="bc-editor" onSubmit={save}>
        <div className="bc-editor-head">
          <h2>{form.id ? `Edit: ${form.title}` : 'New challenge'}</h2>
          <button type="button" className="ph-btn" onClick={() => setForm(null)}>Cancel</button>
        </div>
        <div className="bc-grid2">
          <label>Title<input required maxLength={100} value={form.title} onChange={(e) => set({ title: e.target.value })} /></label>
          <label>Link name <small>(blank = from title)</small><input value={form.slug} onChange={(e) => set({ slug: e.target.value })} placeholder="url-shortener-api" /></label>
        </div>
        <label>One-line summary<input maxLength={280} value={form.summary} onChange={(e) => set({ summary: e.target.value })} /></label>
        <div className="bc-grid4">
          <label>Type
            <select value={form.type} onChange={(e) => set({ type: e.target.value })}>{CHALLENGE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
          </label>
          <label>Difficulty
            <select value={form.difficulty} onChange={(e) => set({ difficulty: e.target.value, xp: form.id ? form.xp : XP_BY_DIFFICULTY[e.target.value] })}>{CHALLENGE_DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}</select>
          </label>
          <label>Minutes<input type="number" min={10} max={600} value={form.minutes} onChange={(e) => set({ minutes: e.target.value })} /></label>
          <label>XP<input type="number" min={0} max={500} value={form.xp} onChange={(e) => set({ xp: e.target.value })} /></label>
        </div>
        <div className="bc-grid2">
          <label>Topics <small>(comma separated)</small><input value={form.topics} onChange={(e) => set({ topics: e.target.value })} /></label>
          <label>Languages <small>(comma separated)</small><input value={form.languages} onChange={(e) => set({ languages: e.target.value })} /></label>
        </div>
        <label>Brief<textarea rows={5} maxLength={6000} value={form.brief} onChange={(e) => set({ brief: e.target.value })} /></label>
        <div className="bc-grid2">
          <label>Requirements <small>(one per line)</small><textarea rows={5} value={form.requirements} onChange={(e) => set({ requirements: e.target.value })} /></label>
          <label>Acceptance criteria <small>(one per line)</small><textarea rows={5} value={form.acceptance} onChange={(e) => set({ acceptance: e.target.value })} /></label>
        </div>
        <fieldset className="bc-rubric-edit">
          <legend>Rubric <small>({total} points; a pass needs {Math.ceil(total * 0.7)})</small></legend>
          {form.rubric.map((r, i) => (
            <div key={i} className="bc-rrow">
              <input value={r.criterion} maxLength={300} placeholder="What the reviewer checks" onChange={(e) => setRow(i, { criterion: e.target.value })} aria-label={`Criterion ${i + 1}`} />
              <input type="number" min={1} max={50} value={r.points} onChange={(e) => setRow(i, { points: e.target.value })} aria-label={`Points for criterion ${i + 1}`} />
              <button type="button" className="ph-btn" disabled={form.rubric.length === 1} onClick={() => set({ rubric: form.rubric.filter((_, j) => j !== i) })} aria-label={`Remove criterion ${i + 1}`}><i className="bi bi-trash" aria-hidden="true" /></button>
            </div>
          ))}
          <button type="button" className="ph-btn" onClick={() => set({ rubric: [...form.rubric, { criterion: '', points: 3 }] })}>+ Add criterion</button>
        </fieldset>
        <label>Hints <small>(one per line)</small><textarea rows={3} value={form.hints} onChange={(e) => set({ hints: e.target.value })} /></label>
        <div className="bc-grid4">
          <label className="bc-span2">Starter repo <small>(optional)</small><input type="url" value={form.starterRepo} onChange={(e) => set({ starterRepo: e.target.value })} placeholder="https://github.com/…" /></label>
          <label>Order<input type="number" value={form.order} onChange={(e) => set({ order: e.target.value })} /></label>
          <label>Status
            <select value={form.status} onChange={(e) => set({ status: e.target.value })}>
              <option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
            </select>
          </label>
        </div>
        {message && <p className="bc-message bad">{message}</p>}
        <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? 'Saving…' : 'Save challenge'}</button>
      </form>
    );
  }

  return (
    <section className="bc-admin">
      <div className="bc-editor-head">
        <p className="ph-muted">{items ? `${items.length} challenge${items.length === 1 ? '' : 's'}` : 'Loading…'}</p>
        <button type="button" className="btn btn-gold" onClick={() => { setMessage(''); setForm({ ...EMPTY }); }}><i className="bi bi-plus-lg" aria-hidden="true" /> New challenge</button>
      </div>
      {message && <p className="host-ok" role="status">{message}</p>}
      {!items && <div className="host-skeleton" />}
      {items?.map((c) => (
        <article key={c.id} className="bc-sub">
          <header>
            <div>
              <strong>{c.title}</strong>
              <span className="ph-muted"> · {typeOf(c.type).label} · {c.difficulty} · {c.minutes} min · {c.xp} XP</span>
              <p className="ph-muted">
                <span className={`bc-state ${c.status}`}>{c.status}</span>
                {' '}{c.counts.submitted || 0} waiting · {c.counts.passed || 0} passed · {c.counts.returned || 0} returned
              </p>
            </div>
            <div className="bc-links">
              {c.status === 'published' && <Link className="ph-btn" to={`/projects/challenges/${c.slug}`}>View</Link>}
              <button type="button" className="ph-btn" onClick={() => { setMessage(''); setForm(toForm(c)); }}><i className="bi bi-pencil" aria-hidden="true" /> Edit</button>
              <button type="button" className="ph-btn" onClick={() => remove(c)} aria-label={`Delete ${c.title}`}><i className="bi bi-trash" aria-hidden="true" /></button>
            </div>
          </header>
        </article>
      ))}
    </section>
  );
}
