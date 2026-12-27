import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { DIFFICULTY } from '../lib/aptitude';
import { useSeo } from '../lib/seo';
import '../css/Aptitude.css';
import '../css/AptitudeRevise.css';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const onDay = (day) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long' });
const questions = (n) => `${n} question${n === 1 ? '' : 's'}`;

function comesBack({ understood, due }) {
  return understood ? 'That’s three times right. It’s marked understood.' : `It comes back on ${onDay(due)}.`;
}

// Smart revision: questions answered wrong before, back after 1, 3 and 7 days.
export default function AptitudeRevise() {
  useSeo({ title: 'Revise', path: '/aptitude/revise', noindex: true });
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [result, setResult] = useState(null);
  const [answers, setAnswers] = useState([]); // true for each right one
  const [busy, setBusy] = useState(false);
  const shownAt = useRef(0);
  const heading = useRef(null);

  const load = useCallback(() => apiRequest('/aptitude/revise').then((r) => {
    setData(r);
    setIndex(0);
    setSelected(null);
    setResult(null);
    setAnswers([]);
    setError('');
    shownAt.current = Date.now();
  }).catch((e) => setError(e.message)), []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const question = data?.questions[index];
  const finished = Boolean(data?.questions.length) && !question;

  const answer = async (choice) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await apiRequest(`/aptitude/revise/${question.id}`, {
        method: 'POST',
        body: JSON.stringify({ selected: choice, seconds: Math.round((Date.now() - shownAt.current) / 1000) }),
      });
      setResult(r);
      setAnswers((list) => [...list, r.correct]);
    } catch (e) {
      // Already answered in another tab: get today's list again.
      if (e.status === 409 || e.status === 404) await load();
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    setIndex(index + 1);
    setSelected(null);
    setResult(null);
    shownAt.current = Date.now();
    heading.current?.focus();
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const right = answers.filter(Boolean).length;
  const mark = (i) => {
    if (!result) return selected === i ? 'is-selected' : '';
    if (i === result.answer) return 'is-correct';
    return i === result.selected ? 'is-wrong' : '';
  };

  return (
    <>
      <Navbar />
      <main className="apt-page">
        <div className="container apt-body rev">
          <header>
            <Link to="/aptitude/mistakes" className="apt-back dark"><i className="bi bi-arrow-left" aria-hidden="true" /> Mistake notebook</Link>
            <h1 ref={heading} tabIndex={-1}>{question ? `Revise: ${index + 1} of ${data.questions.length}` : 'Revise'}</h1>
            {question && (
              <div className="rev-bar" aria-hidden="true">
                {data.questions.map((q, i) => <span key={q.id} className={i >= answers.length ? '' : answers[i] ? 'is-right' : 'is-wrong'} />)}
              </div>
            )}
          </header>

          {!user && (
            <section className="apt-signin">
              <i className="bi bi-person-lock" aria-hidden="true" />
              <div><strong>Sign in to revise</strong><span>The questions you got wrong are saved to your account.</span></div>
              <Link to="/login" state={{ from: '/aptitude/revise' }} className="apt-btn apt-btn-primary">Sign in</Link>
            </section>
          )}
          {error && <p className="apt-error" role="alert">{error}</p>}
          {user && !data && !error && <div className="apt-qcard apt-skeleton tall" />}

          {question && (
            <article className="apt-qcard">
              <div className="apt-qmeta">
                <span className="apt-chip">{question.topicName}</span>
                <span className={`apt-chip diff-${DIFFICULTY[question.difficulty]?.tone}`}>{DIFFICULTY[question.difficulty]?.label}</span>
                <span className="apt-marks">{question.step ? `Right ${question.step} of ${data.gaps.length} times` : 'You got this wrong before'}</span>
              </div>
              <p className="apt-statement">{question.statement}</p>
              <div className="apt-options" role="radiogroup" aria-label="Options">
                {question.options.map((option, i) => (
                  <button key={i} type="button" role="radio" aria-checked={(result ? result.selected : selected) === i} className={`apt-option ${mark(i)}`} onClick={() => setSelected(i)} disabled={Boolean(result) || busy}>
                    <span className="apt-letter">{LETTERS[i]}</span>
                    <span>{option}</span>
                    {mark(i) === 'is-correct' && <i className="bi bi-check-circle-fill" aria-label="Correct answer" />}
                    {mark(i) === 'is-wrong' && <i className="bi bi-x-circle-fill" aria-label="Your answer" />}
                  </button>
                ))}
              </div>

              <div aria-live="polite">
                {result && (
                  <div className={`apt-result ${result.correct ? 'ok' : 'bad'}`}>
                    <div className="apt-result-head">
                      <strong>{result.correct ? 'Correct' : `The answer is ${LETTERS[result.answer]}`}</strong>
                      <span>{comesBack(result.revision)}</span>
                    </div>
                    <p className="apt-explain">{result.explanation}</p>
                    {result.shortcut && <p className="apt-explain rev-shortcut"><b>Shortcut:</b> {result.shortcut}</p>}
                  </div>
                )}
              </div>

              <div className="apt-qactions">
                {result ? (
                  <button type="button" className="apt-btn apt-btn-primary" onClick={next}>{index + 1 < data.questions.length ? 'Next question' : 'Finish'}</button>
                ) : (
                  <div className="apt-qactions-left">
                    <button type="button" className="apt-btn apt-btn-primary" onClick={() => answer(selected)} disabled={selected === null || busy}>{busy ? 'Checking…' : 'Check answer'}</button>
                    <button type="button" className="apt-btn" onClick={() => answer(null)} disabled={busy}>I don’t know</button>
                  </div>
                )}
              </div>
            </article>
          )}

          {finished && (
            <section className="apt-qcard rev-end">
              <h2>{right} of {answers.length} right</h2>
              <p>{right === answers.length ? 'Every one of them stuck.' : right ? 'The ones you got right wait longer before they return. The rest come back tomorrow.' : 'They come back tomorrow, so read the solutions once more.'}</p>
              {data.ready > data.questions.length && <p>{questions(data.ready - data.questions.length)} more {data.ready - data.questions.length === 1 ? 'is' : 'are'} waiting. You’ve reached today’s limit of {data.eachDay}, so they’ll be here tomorrow.</p>}
              <div className="apt-qactions-left">
                <Link to="/aptitude/daily" className="apt-btn apt-btn-primary">Today’s challenge</Link>
                <Link to="/aptitude/mistakes" className="apt-btn">Mistake notebook</Link>
              </div>
            </section>
          )}

          {data && !data.questions.length && (
            <section className="apt-qcard rev-end">
              <h2>{data.doneToday ? 'You’re done for today' : 'Nothing to revise today'}</h2>
              <p>
                {data.ready ? `${questions(data.ready)} more will be here tomorrow. The limit is ${data.eachDay} a day.`
                  : data.next ? `Your next questions come back on ${onDay(data.next)}.`
                    : 'When you get an aptitude question wrong, it comes back here after 1, 3 and 7 days until you know it.'}
              </p>
              <div className="apt-qactions-left"><Link to="/aptitude/practice" className="apt-btn apt-btn-primary">Practise questions</Link></div>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
