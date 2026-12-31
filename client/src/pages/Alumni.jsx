import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { isAdminUser } from '../lib/roles';
import { useSeo } from '../lib/seo';
import '../css/Recruitments.css';
import '../css/Alumni.css';

const post = (path, body, method = 'POST') => apiRequest(path, { method, body: JSON.stringify(body) });
const initials = (name) => name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: 40 }, (_, i) => String(thisYear - i));
const unique = (list) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));

// Runs a request, keeping track of whether it's busy and what went wrong.
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work) => {
    setBusy(true);
    setError('');
    try {
      await work();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function Person({ x, note }) {
  return (
    <div className="al-person">
      <span className="rec-avatar" aria-hidden="true">{x.avatarUrl ? <img src={x.avatarUrl} alt="" loading="lazy" /> : initials(x.name)}</span>
      <div>
        <h2>{x.username ? <Link to={`/user/${x.username}`}>{x.name}</Link> : x.name}</h2>
        <small className="rec-muted">{note}</small>
      </div>
    </div>
  );
}

function AskForm({ alum, asksLeft, onAsked }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const { busy, error, run } = useAction();
  const id = `al-ask-${alum.id}`;
  if (!open) return <button type="button" className="rec-btn" onClick={() => setOpen(true)}>Ask a question</button>;
  if (!asksLeft) return <p className="rec-muted small">You’ve asked your 3 questions for this week. Try again in a few days.</p>;
  const send = async (event) => {
    event.preventDefault();
    if (await run(async () => onAsked(alum, (await post(`/alumni/${alum.id}/questions`, { text })).asksLeft))) {
      setText('');
      setOpen(false);
    }
  };
  return (
    <form className="al-form" onSubmit={send}>
      <label htmlFor={id} className="rec-label">Your question for {alum.name}</label>
      <textarea id={id} rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} required />
      <small className="rec-muted">They see your name. They may share the question and answer on this page, without your name. You can ask {asksLeft} more this week.</small>
      {error && <p className="rec-error" role="alert">{error}</p>}
      <div className="rec-actions">
        <button className="rec-btn rec-btn-primary" disabled={busy || text.trim().length < 10}>Send</button>
        <button type="button" className="rec-btn" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

function Card({ x, me, member, asksLeft, admin, onAsked, onRemove }) {
  const work = [x.role, x.company].filter(Boolean).join(' at ');
  return (
    <article className="rec-card al-card">
      <div className="rec-card-body">
        <Person x={x} note={`Class of ${x.graduationYear}${x.department ? `, ${x.department}` : ''}`} />
        {work && <p className="al-work">{work}{x.city && `, ${x.city}`}</p>}
        {!work && x.city && <p>{x.city}</p>}
        {x.advice && <blockquote>{x.advice}</blockquote>}
        {x.interviews.length > 0 && (
          <p>Interviews they wrote about: {x.interviews.map((i, n) => <span key={i.id}>{n > 0 && ', '}<Link to={`/interviews/${i.id}`}>{i.company} ({i.role})</Link></span>)}</p>
        )}
        {x.answers.length > 0 && (
          <details>
            <summary>{x.answers.length === 1 ? '1 answered question' : `${x.answers.length} answered questions`}</summary>
            {x.answers.map((a) => (
              <div key={a.id} className="al-answer">
                <strong>{a.question}</strong>
                <p>{a.answer}</p>
                {admin && <button type="button" className="rec-link danger" onClick={() => onRemove(a)}>Remove from the site</button>}
              </div>
            ))}
          </details>
        )}
        <div className="rec-card-meta">
          {member && !me && x.open ? <AskForm alum={x} asksLeft={asksLeft} onAsked={onAsked} /> : <span>{me ? 'This is you' : x.open ? 'Open to questions' : 'Not taking questions right now'}</span>}
        </div>
      </div>
    </article>
  );
}

// The member's own place: asking to join, waiting, or their details once confirmed.
function JoinForm({ me, onChange }) {
  const [year, setYear] = useState(YEARS.includes(me.graduationYear) ? me.graduationYear : '');
  const [about, setAbout] = useState(me.about || '');
  const { busy, error, run } = useAction();
  const send = (event) => {
    event.preventDefault();
    run(async () => onChange((await post('/alumni/me', { graduationYear: year, about })).me, 'Sent. An admin will check it, and you’ll get a notification.'));
  };
  return (
    <form className="al-form" onSubmit={send}>
      <label htmlFor="al-year" className="rec-label">The year you graduated</label>
      <select id="al-year" value={year} onChange={(e) => setYear(e.target.value)} required>
        <option value="">Choose a year</option>
        {YEARS.map((y) => <option key={y}>{y}</option>)}
      </select>
      <label htmlFor="al-about" className="rec-label">How were you part of the club?</label>
      <textarea id="al-about" rows={3} minLength={10} maxLength={300} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="Your role, the years you were active, or a member who knows you" required />
      <small className="rec-muted">Only admins see this.</small>
      {error && <p className="rec-error" role="alert">{error}</p>}
      <div className="rec-actions"><button className="rec-btn rec-btn-primary" disabled={busy}>{me.status ? 'Save and ask again' : 'Ask to join'}</button></div>
    </form>
  );
}

function DetailsForm({ me, onChange }) {
  const [form, setForm] = useState({ company: me.company, role: me.role, city: me.city, advice: me.advice, open: me.open });
  const { busy, error, run } = useAction();
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const save = (event) => {
    event.preventDefault();
    run(async () => onChange((await post('/alumni/me', form, 'PUT')).me, 'Your details are saved.'));
  };
  const field = (key, label, max) => <div><label htmlFor={`al-${key}`} className="rec-label">{label}</label><input id={`al-${key}`} maxLength={max} value={form[key]} onChange={set(key)} /></div>;
  return (
    <form className="al-form" onSubmit={save}>
      <div className="rec-grid-2">
        {field('company', 'Company', 80)}
        {field('role', 'Your role', 80)}
        {field('city', 'City (optional)', 60)}
      </div>
      <label htmlFor="al-advice" className="rec-label">One piece of advice for students</label>
      <textarea id="al-advice" rows={2} maxLength={280} value={form.advice} onChange={set('advice')} />
      <label className="rec-check">
        <input type="checkbox" checked={form.open} onChange={set('open')} />
        <span><strong>Open to questions</strong><small>Students can ask you here, up to 3 questions a week each. You answer when you like. Your email address is never shown.</small></span>
      </label>
      {error && <p className="rec-error" role="alert">{error}</p>}
      <div className="rec-actions"><button className="rec-btn rec-btn-primary" disabled={busy}>Save</button></div>
    </form>
  );
}

function MyPlace({ me, onChange }) {
  const [open, setOpen] = useState(me.status === 'confirmed' && !me.company);
  const { busy, error, run } = useAction();
  const changed = (next, message) => {
    setOpen(false);
    onChange(next, message);
  };
  const withdraw = () => window.confirm('Take back your request?') && run(async () => onChange((await apiRequest('/alumni/me', { method: 'DELETE' })).me, 'Your request was taken back.'));
  const confirmed = me.status === 'confirmed';
  return (
    <section className="rec-admin-row al-mine" aria-label="Your place">
      <div className="al-mine-text">
        <h2>{confirmed ? 'Your place on this page' : me.status === 'pending' ? 'An admin is checking your request' : me.status === 'declined' ? 'Your request wasn’t confirmed' : 'Have you graduated?'}</h2>
        <p className="rec-muted">
          {confirmed && 'Keep your job up to date, and choose whether students can ask you questions.'}
          {me.status === 'pending' && 'You’ll get a notification when it’s done. You can still correct it.'}
          {me.status === 'declined' && `${me.reason} You can correct your details and ask again.`}
          {!me.status && 'Join as alumni: show where you are now and help the students after you. Your points and badges stay, but you leave the student leaderboards.'}
        </p>
        {error && <p className="rec-error" role="alert">{error}</p>}
      </div>
      {!open && (
        <div className="rec-actions">
          <button type="button" className="rec-btn rec-btn-primary" onClick={() => setOpen(true)}>{confirmed ? 'Edit your details' : me.status ? 'Correct it' : 'Join as alumni'}</button>
          {me.status && !confirmed && <button type="button" className="rec-btn" disabled={busy} onClick={withdraw}>Take it back</button>}
        </div>
      )}
      {open && (confirmed ? <DetailsForm me={me} onChange={changed} /> : <JoinForm me={me} onChange={changed} />)}
    </section>
  );
}

function Received({ x, onChange }) {
  const [text, setText] = useState(x.answer);
  const [share, setShare] = useState(x.public);
  const [editing, setEditing] = useState(x.status === 'waiting');
  const { busy, error, run } = useAction();
  const id = `al-answer-${x.id}`;
  const send = async (event) => {
    event.preventDefault();
    if (await run(async () => onChange(await post(`/alumni/questions/${x.id}`, { answer: text, public: share }, 'PUT')))) setEditing(false);
  };
  return (
    <article className="rec-admin-row">
      <div className="rec-admin-main">
        <Person x={x.from} note={x.from.year} />
        <p className="al-text">{x.text}</p>
        {!editing && <div className="al-answer"><p>{x.answer}</p><small className="rec-muted">{x.public ? 'Shared on the alumni page, without their name' : 'Only they can see this'}</small></div>}
      </div>
      {editing ? (
        <form className="al-form" onSubmit={send}>
          <label htmlFor={id} className="rec-label">Your answer</label>
          <textarea id={id} rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} required />
          <label className="rec-check">
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
            <span><strong>Share it with everyone</strong><small>The question and answer appear on your card, without the student’s name.</small></span>
          </label>
          {error && <p className="rec-error" role="alert">{error}</p>}
          <div className="rec-actions">
            <button className="rec-btn rec-btn-primary" disabled={busy || !text.trim()}>{x.status === 'waiting' ? 'Send answer' : 'Save'}</button>
            {x.status === 'waiting' && <button type="button" className="rec-btn" disabled={busy} onClick={() => run(async () => onChange(await post(`/alumni/questions/${x.id}/decline`, {})))}>I can’t answer this</button>}
          </div>
        </form>
      ) : <button type="button" className="rec-btn" onClick={() => setEditing(true)}>Edit answer</button>}
    </article>
  );
}

const ASKED = { waiting: 'Waiting for an answer', declined: 'They can’t answer this one' };

function Questions({ alum }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => apiRequest('/alumni/questions').then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const remove = async (x) => {
    if (!window.confirm('Remove this question? Its answer goes too, and it still counts as one of your 3 for the week.')) return;
    await apiRequest(`/alumni/questions/${x.id}`, { method: 'DELETE' }).catch((e) => setError(e.message));
    load();
  };
  if (!data) return error ? <p className="rec-error" role="alert">{error}</p> : <p className="rec-muted">Loading…</p>;
  const { asked, received } = data;
  return (
    <>
      {error && <p className="rec-error" role="alert">{error}</p>}
      {(alum || received.length > 0) && (
        <section>
          <h2 className="al-heading">Questions for you</h2>
          {!received.length && <p className="rec-muted">Nobody has asked you anything yet.</p>}
          {received.map((x) => <Received key={`${x.id}-${x.status}`} x={x} onChange={setData} />)}
        </section>
      )}
      <section>
        <h2 className="al-heading">Questions you asked</h2>
        {!asked.length && <p className="rec-muted">None yet. Choose someone who is open to questions.</p>}
        {asked.map((x) => (
          <article key={x.id} className="rec-admin-row">
            <div className="rec-admin-main">
              <Person x={x.to} note={ASKED[x.status] || (x.public ? 'Answered, and shared without your name' : 'Answered')} />
              <p className="al-text">{x.text}</p>
              {x.answer && <div className="al-answer"><p>{x.answer}</p></div>}
            </div>
            <button type="button" className="rec-btn danger" onClick={() => remove(x)}>Remove</button>
          </article>
        ))}
      </section>
    </>
  );
}

// Past members: where they are now, their advice, and questions to those who are open to them.
export default function Alumni() {
  useSeo({ title: 'Alumni', path: '/alumni', noindex: true });
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const member = user?.role === 'user';
  const tab = member && params.get('tab') === 'questions' ? 'questions' : 'people';
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState({ text: '', error: false });
  const [filter, setFilter] = useState({ company: '', department: '', graduationYear: '' });

  const load = useCallback(() => apiRequest('/alumni').then(setData).catch((e) => setMsg({ text: e.message, error: true })), []);
  useEffect(() => { load(); }, [load]);

  const all = data?.alumni || [];
  const shown = all.filter((x) => Object.entries(filter).every(([key, value]) => !value || x[key] === value));
  const onMine = (me, text) => {
    setData((d) => ({ ...d, me }));
    setMsg({ text, error: false });
    load();
  };
  const onAsked = (alum, asksLeft) => {
    setData((d) => ({ ...d, asksLeft }));
    setMsg({ text: `Your question was sent to ${alum.name}. You’ll get a notification when they answer.`, error: false });
  };
  const removeAnswer = async (a) => {
    if (!window.confirm('Remove this question and answer from the site? This can’t be undone.')) return;
    await apiRequest(`/alumni/questions/${a.id}`, { method: 'DELETE' }).then(load).catch((e) => setMsg({ text: e.message, error: true }));
  };
  const pick = (key, label, options) => options.length > 1 && (
    <select className="al-filter" aria-label={label} value={filter[key]} onChange={(e) => setFilter((f) => ({ ...f, [key]: e.target.value }))}>
      <option value="">{label}</option>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  return (
    <>
      <Navbar />
      <main className="rec-page">
        <header className="rec-hero">
          <div className="container rec-hero-inner">
            <div>
              <h1>Alumni</h1>
              <p>Past CodeSphere members: where they are now, and what they’d tell you.</p>
            </div>
          </div>
        </header>
        <div className="container rec-body">
          {msg.text && <p className={msg.error ? 'rec-error' : 'rec-ok'} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
          {!data && !msg.error && <p className="rec-muted">Loading…</p>}
          {data && (
            <>
              {data.me && tab === 'people' && <MyPlace key={data.me.status} me={data.me} onChange={onMine} />}
              <div className="rec-filters al-filters">
                {member && (
                  <div className="rec-seg" role="group" aria-label="Show">
                    {[['people', 'People'], ['questions', 'My questions']].map(([value, label]) => (
                      <button key={value} type="button" aria-pressed={tab === value} className={tab === value ? 'on' : ''} onClick={() => setParams(value === 'people' ? {} : { tab: value })}>{label}</button>
                    ))}
                  </div>
                )}
                {tab === 'people' && (
                  <div className="rec-actions">
                    {pick('company', 'Every company', unique(all.map((x) => x.company)))}
                    {pick('department', 'Every department', unique(all.map((x) => x.department)))}
                    {pick('graduationYear', 'Every year', unique(all.map((x) => x.graduationYear)).reverse())}
                  </div>
                )}
              </div>
              {tab === 'questions' ? <Questions alum={data.me?.status === 'confirmed'} /> : (
                <>
                  {!shown.length && (
                    <div className="rec-empty">
                      <h2>{all.length ? 'Nobody matches that' : 'Nobody is here yet'}</h2>
                      <p className="rec-muted">{all.length ? 'Try another company, department or year.' : 'Past members appear here once an admin has confirmed them.'}</p>
                    </div>
                  )}
                  <div className="rec-grid al-grid">
                    {shown.map((x) => <Card key={x.id} x={x} me={x.id === String(user?.id || user?._id)} member={member} asksLeft={data.asksLeft} admin={isAdminUser(user)} onAsked={onAsked} onRemove={removeAnswer} />)}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
