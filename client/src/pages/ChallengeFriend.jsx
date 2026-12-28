import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MemberLink from '../components/MemberLink';
import ShareButton from '../components/ShareButton';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatDuration } from '../lib/aptitude';
import { useSeo } from '../lib/seo';
import '../css/Aptitude.css';
import '../css/AptitudeRevise.css';
import '../css/ChallengeFriend.css';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const post = (path, body = {}) => apiRequest(path, { method: 'POST', body: JSON.stringify(body) });

function SignIn({ from, title }) {
  return (
    <section className="apt-signin">
      <i className="bi bi-person-lock" aria-hidden="true" />
      <div><strong>{title}</strong><span>It’s free, and you come straight back here.</span></div>
      <Link to="/login" state={{ from }} className="apt-btn apt-btn-primary">Sign in</Link>
    </section>
  );
}

// Picking a topic, and the challenges this member made or took.
function Home({ user }) {
  const navigate = useNavigate();
  const [groups, setGroups] = useState(null);
  const [topic, setTopic] = useState('');
  const [mine, setMine] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const member = user?.role === 'user';

  useEffect(() => {
    if (!member) return undefined;
    let cancelled = false;
    Promise.all([apiRequest('/aptitude/catalog'), apiRequest('/aptitude-challenges/topics'), apiRequest('/aptitude-challenges')])
      .then(([catalog, open, list]) => {
        if (cancelled) return;
        const ready = new Set(open.topics);
        setGroups(catalog.categories.map((c) => ({ name: c.name, topics: c.topics.filter((t) => ready.has(t.slug)) })).filter((c) => c.topics.length));
        setMine(list.challenges);
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [member]);

  const make = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { code } = await post('/aptitude-challenges', { topic });
      navigate(`/aptitude/challenge/${code}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      <header>
        <Link to="/aptitude" className="apt-back dark"><i className="bi bi-arrow-left" aria-hidden="true" /> Aptitude</Link>
        <h1>Challenge a friend</h1>
        <p className="apt-muted">Pick a topic and answer five questions. Then send the link: your friend gets the same five, and you both see who did better.</p>
      </header>
      {error && <p className="apt-error" role="alert">{error}</p>}
      {!user && <SignIn from="/aptitude/challenge" title="Sign in to challenge a friend" />}
      {user && !member && <section className="apt-qcard">Challenges are for members. Sign in with your member account to start one.</section>}
      {member && !groups && !error && <div className="apt-qcard apt-skeleton" />}
      {groups && (
        <form className="apt-qcard cf-form" onSubmit={make}>
          <label>
            Topic
            <select value={topic} onChange={(e) => setTopic(e.target.value)} required>
              <option value="">Choose a topic</option>
              {groups.map((g) => <optgroup key={g.name} label={g.name}>{g.topics.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}</optgroup>)}
            </select>
          </label>
          <button type="submit" className="apt-btn apt-btn-primary" disabled={busy || !topic}>{busy ? 'Making it…' : 'Make the challenge'}</button>
        </form>
      )}
      {mine?.length > 0 && (
        <section className="apt-qcard">
          <h2 className="cf-h2">Your challenges</h2>
          <ul className="cf-list">
            {mine.map((c) => (
              <li key={c.code}>
                <Link to={`/aptitude/challenge/${c.code}`}>
                  <strong>{c.topicName}{c.mine ? '' : ` from ${c.by}`}</strong>
                  <span>{c.done ? `You got ${c.correct} of ${c.count}` : c.open ? 'Your turn' : 'Closed'}{c.others > 0 && `, ${c.others} other${c.others === 1 ? '' : 's'} finished`}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const draftKey = (code) => `apt-challenge-${code}`;
function readDraft(code, n) {
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey(code)));
    if (Array.isArray(saved) && saved.length === n) return saved;
  } catch { /* No draft. */ }
  return Array(n).fill(null);
}

// The five questions against the clock. The server holds the real time.
function Run({ c, onDone, onError }) {
  const [answers, setAnswers] = useState(() => readDraft(c.code, c.count));
  const [end] = useState(() => Date.now() + new Date(c.deadline).getTime() - new Date(c.serverNow).getTime());
  const [left, setLeft] = useState(c.seconds);
  const [busy, setBusy] = useState(false);
  const latest = useRef(answers);
  const sent = useRef(false);

  const send = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    try {
      const r = await post(`/aptitude-challenges/${c.code}/submit`, { answers: latest.current });
      try { localStorage.removeItem(draftKey(c.code)); } catch { /* Storage is off. */ }
      onDone(r.challenge);
    } catch (e) {
      onError(e.message);
      setBusy(false);
      // Let them, or the clock, try again shortly.
      setTimeout(() => { sent.current = false; }, 3000);
    }
  }, [c.code, onDone, onError]);

  useEffect(() => {
    const tick = () => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(s);
      if (!s) send();
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [end, send]);

  const pick = (question, option) => {
    const next = latest.current.map((a, i) => (i === question ? option : a));
    latest.current = next;
    setAnswers(next);
    try { localStorage.setItem(draftKey(c.code), JSON.stringify(next)); } catch { /* Storage is off. */ }
  };
  const done = answers.filter((a) => a !== null).length;

  return (
    <div className="cf-run">
      <div className={`cf-clock ${left <= 30 ? 'is-low' : ''}`}><span>{done} of {c.count} answered</span><span role="timer" aria-label="Time left">{clock(left)}</span></div>
      {c.questions.map((q, i) => q && (
        <article key={q.id} className="apt-qcard">
          <p className="apt-statement" id={`cf-q${i}`}><b>{i + 1}.</b> {q.statement}</p>
          <div className="apt-options" role="radiogroup" aria-labelledby={`cf-q${i}`}>
            {q.options.map((option, o) => (
              <button key={o} type="button" role="radio" aria-checked={answers[i] === o} className={`apt-option ${answers[i] === o ? 'is-selected' : ''}`} onClick={() => pick(i, o)} disabled={busy}>
                <span className="apt-letter">{LETTERS[o]}</span><span>{option}</span>
              </button>
            ))}
          </div>
        </article>
      ))}
      <div><button type="button" className="apt-btn apt-btn-primary" onClick={send} disabled={busy}>{busy ? 'Sending…' : done < c.count ? `Send with ${c.count - done} blank` : 'Send my answers'}</button></div>
    </div>
  );
}

function headline(players, count) {
  const me = players.find((p) => p.you);
  if (players.length === 1) return `You got ${me.correct} of ${count}`;
  const [first, second] = players;
  if (first.correct === second.correct && first.seconds === second.seconds && (first.you || second.you)) return 'It’s a draw';
  return first.you ? 'You’re ahead' : `${first.name} is ahead`;
}

function Result({ c, onRefresh }) {
  const me = c.players.find((p) => p.you);
  return (
    <>
      <section className="apt-qcard rev-end">
        <h2 aria-live="polite">{headline(c.players, c.count)}</h2>
        <ol className="cf-scores">
          {c.players.map((p, i) => (
            <li key={p.username || i} className={p.you ? 'is-you' : ''}>
              <strong>{p.you ? 'You' : <MemberLink user={p.username ? p : null} name={p.name} />}</strong>
              <span><b>{p.correct} of {c.count}</b> in {formatDuration(p.seconds)}</span>
            </li>
          ))}
        </ol>
        {c.players.length > 1 && <p className="apt-muted">Most right answers wins. If that’s level, the faster one does.</p>}
        {c.playing > 0 && <p className="apt-muted">{c.playing} still answering.</p>}
        {c.players.length === 1 && (c.mine || !c.playing) && <p>{c.open ? 'Now send the link. Your score stays hidden from your friend until they finish.' : 'The link has closed, so nobody else can join.'}</p>}
        <div className="apt-qactions-left">
          {c.open && !c.full && <ShareButton title={`Can you beat me at ${c.topicName}?`} text="Same five questions, five minutes." path={`/aptitude/challenge/${c.code}`} label="Send to a friend" />}
          <button type="button" className="apt-btn" onClick={onRefresh}>Check for new scores</button>
          <Link to="/aptitude/challenge" className="apt-btn">New challenge</Link>
        </div>
      </section>
      <h2 className="cf-h2">The answers</h2>
      {c.questions.map((q, i) => q && (
        <article key={q.id} className="apt-qcard">
          <p className="apt-statement"><b>{i + 1}.</b> {q.statement}</p>
          <div className={`apt-result ${q.selected === q.answer ? 'ok' : 'bad'}`}>
            <div className="apt-result-head">
              <strong>{q.selected === q.answer ? 'Correct' : `The answer is ${LETTERS[q.answer]}`}: {q.options[q.answer]}</strong>
              {q.selected !== q.answer && <span>{q.selected >= 0 ? `You chose ${LETTERS[q.selected]}: ${q.options[q.selected]}` : 'You left this blank'}</span>}
            </div>
            <p className="apt-explain">{q.explanation}</p>
            {q.shortcut && <p className="apt-explain rev-shortcut"><b>Shortcut:</b> {q.shortcut}</p>}
          </div>
        </article>
      ))}
      {me.correct < c.count && <p className="apt-muted">The ones you got wrong are in your <Link to="/aptitude/mistakes">mistake notebook</Link>.</p>}
    </>
  );
}

function Play({ code, user }) {
  const [c, setC] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const path = `/aptitude-challenges/${code}`;

  const load = useCallback(() => apiRequest(path).then((r) => {
    setC(r.challenge);
    setError('');
  }).catch((e) => setError(e.message)), [path]);
  useEffect(() => {
    load();
  }, [load, user]);

  const begin = async () => {
    setBusy(true);
    setError('');
    try {
      setC((await post(`${path}/start`)).challenge);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const finished = useCallback((next) => {
    setC(next);
    setError('');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const blocked = c && (!c.open ? 'This challenge has closed. Links work for 7 days.' : c.full ? 'This challenge is full.' : '');

  return (
    <>
      <header>
        <Link to="/aptitude/challenge" className="apt-back dark"><i className="bi bi-arrow-left" aria-hidden="true" /> Challenge a friend</Link>
        <h1>{!c ? 'Challenge' : c.mine || c.state !== 'new' ? c.topicName : `${c.by} challenged you`}</h1>
      </header>
      {error && <p className="apt-error" role="alert">{error}</p>}
      {!c && !error && <div className="apt-qcard apt-skeleton tall" />}
      {!c && error && <div><Link to="/aptitude/challenge" className="apt-btn">Start your own challenge</Link></div>}
      {c?.state === 'new' && (
        <section className="apt-qcard rev-end">
          <h2>{c.mine ? 'You go first' : `Five questions on ${c.topicName}`}</h2>
          {blocked ? <p>{blocked}</p> : <p>You have {c.seconds / 60} minutes and one go. The clock starts when you press Start.{c.mine ? ' Your friend gets the same five questions.' : ' You’ll see both scores when you finish.'}</p>}
          <div className="apt-qactions-left">
            {blocked ? <Link to="/aptitude/challenge" className="apt-btn apt-btn-primary">Start your own</Link>
              : user?.role === 'user' && <button type="button" className="apt-btn apt-btn-primary" onClick={begin} disabled={busy}>{busy ? 'Starting…' : 'Start'}</button>}
          </div>
          {user && user.role !== 'user' && !blocked && <p className="apt-muted">Sign in with your member account to take it.</p>}
        </section>
      )}
      {c?.state === 'new' && !user && !blocked && <SignIn from={`/aptitude/challenge/${code}`} title="Sign in to take the challenge" />}
      {c?.state === 'started' && <Run c={c} onDone={finished} onError={setError} />}
      {c?.state === 'done' && <Result c={c} onRefresh={load} />}
    </>
  );
}

// /aptitude/challenge and /aptitude/challenge/:code
export default function ChallengeFriend() {
  const { code } = useParams();
  const { user } = useAuth();
  useSeo({ title: 'Challenge a friend', description: 'Pick an aptitude topic, answer five questions and send a friend the same five. See who does better.', path: '/aptitude/challenge', noindex: Boolean(code) });
  return (
    <>
      <Navbar />
      <main className="apt-page">
        <div className="container apt-body rev">
          {code ? <Play key={code} code={code} user={user} /> : <Home user={user} />}
        </div>
      </main>
      <Footer />
    </>
  );
}
