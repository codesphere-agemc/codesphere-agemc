import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import ShareButton from '../components/ShareButton';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import '../css/Aptitude.css';
import { useSeo } from '../lib/seo';

const TEST_FILTERS = [
  ['all', 'All'],
  ['verbal', 'Verbal Aptitude'],
  ['logical', 'Logical Reasoning'],
  ['quantitative', 'Quantitative'],
  ['data-interpretation', 'Data Interpretation'],
  ['technical', 'Technical'],
  ['gate-pyqs', 'GATE PYQs'],
];
const matchesCategory = (test, category) => category === 'all' || test.sections?.some((s) => s.category === category);

const marking = (t) => `+${t.marksPerQuestion} / ${t.negativeMarks ? `−${t.negativeMarks}` : 'no negative'}`;
const formatDate = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

// Mock tests, plus the student's previous attempts.
export default function AptitudeTests() {
  useSeo({ title: 'Aptitude Mock Tests', description: 'Timed aptitude mock tests with negative marking, like TCS NQT, Infosys and other placement exams. Full solutions and topic-wise analysis after every test.', path: '/aptitude/tests' });
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Loaded list, tagged with its view so switching views never shows the other list.
  const [loaded, setLoaded] = useState({ view: null, tests: null });
  const [attempts, setAttempts] = useState([]);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null); // test about to start
  const [starting, setStarting] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const category = TEST_FILTERS.some(([k]) => k === searchParams.get('category')) ? searchParams.get('category') : 'all';
  // A shared link (?test=slug) opens that test: scroll to it, highlight it and,
  // for a signed-in student who can take it, show the "Begin test" box.
  const sharedSlug = searchParams.get('test') || '';
  // Two lists: full mock tests, and 10-question topic tests (?view=topics).
  const view = searchParams.get('view') === 'topics' || sharedSlug.startsWith('topic-') ? 'topics' : 'mocks';
  const tests = loaded.view === view ? loaded.tests : null;
  const openedShared = useRef('');

  const setView = (next) => {
    const p = new URLSearchParams(searchParams);
    p.delete('test');
    p.delete('category');
    if (next === 'topics') p.set('view', 'topics');
    else p.delete('view');
    setSearchParams(p);
  };

  const setCategory = (next) => {
    const p = new URLSearchParams(searchParams);
    if (next === 'all') p.delete('category');
    else p.set('category', next);
    setSearchParams(p);
  };

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/aptitude/tests${view === 'topics' ? '?kind=topic' : ''}`).then((r) => !cancelled && setLoaded({ view, tests: r.tests })).catch((e) => !cancelled && setError(e.message));
    if (user) apiRequest('/aptitude/tests/attempts').then((r) => !cancelled && setAttempts(r.attempts)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, view]);

  useEffect(() => {
    if (location.hash === '#previous' && attempts.length) document.getElementById('previous')?.scrollIntoView();
  }, [location.hash, attempts.length]);

  useEffect(() => {
    if (!sharedSlug || !tests || openedShared.current === sharedSlug) return;
    const t = tests.find((x) => x.slug === sharedSlug);
    if (!t) return;
    openedShared.current = sharedSlug;
    document.getElementById(`test-${t.slug}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const canStart = user && !t.inProgress && t.open && !(t.maxAttempts && t.attemptsUsed >= t.maxAttempts);
    if (canStart) setTimeout(() => setConfirm(t), 0);
  }, [sharedSlug, tests, user]);

  const closeConfirm = () => {
    setConfirm(null);
    if (sharedSlug) {
      const p = new URLSearchParams(searchParams);
      p.delete('test');
      setSearchParams(p, { replace: true });
    }
  };

  const start = async () => {
    setStarting(true);
    setError('');
    try {
      const r = await apiRequest(`/aptitude/tests/${confirm.slug}/start`, { method: 'POST' });
      navigate(`/aptitude/exam/${r.attemptId}`);
    } catch (e) {
      setError(e.message);
      setConfirm(null);
      setStarting(false);
    }
  };

  const action = (t) => {
    if (!user) return <Link to="/login" state={{ from: `/aptitude/tests?test=${encodeURIComponent(t.slug)}` }} className="apt-btn apt-btn-primary">Sign in to start</Link>;
    if (t.inProgress) return <Link to={`/aptitude/exam/${t.inProgress}`} className="apt-btn apt-btn-primary"><i className="bi bi-play-fill" aria-hidden="true" /> Resume</Link>;
    if (!t.open) return <span className="apt-btn" aria-disabled="true">Closed</span>;
    if (t.maxAttempts && t.attemptsUsed >= t.maxAttempts) return <span className="apt-btn" aria-disabled="true">No attempts left</span>;
    return <button type="button" className="apt-btn apt-btn-primary" onClick={() => setConfirm(t)}><i className="bi bi-play-fill" aria-hidden="true" /> {t.attemptsUsed ? 'Take again' : 'Start test'}</button>;
  };

  return (
    <>
      <Navbar />
      <main className="apt-page">
        <header className="apt-hero small">
          <div className="container apt-hero-inner">
            <div>
              <Link to="/aptitude" className="apt-back"><i className="bi bi-arrow-left" aria-hidden="true" /> Aptitude</Link>
              <span className="apt-eyebrow"><i className="bi bi-stopwatch" aria-hidden="true" /> Mock tests</span>
              <h1>Timed tests, real exam feel</h1>
              <p>Fresh questions every attempt, a server-side timer, negative marking and full solutions when you finish.</p>
            </div>
            <div className="apt-hero-count">
              <strong>{tests ? tests.length : '…'}</strong>
              <span>{view === 'topics' ? 'topic tests available' : 'mock tests available'}</span>
            </div>
          </div>
        </header>

        <div className="container apt-body">
          {error && <p className="apt-error">{error}</p>}
          <div className="apt-view-tabs" role="tablist" aria-label="Kind of test">
            <button type="button" role="tab" aria-selected={view === 'mocks'} className={view === 'mocks' ? 'is-on' : ''} onClick={() => setView('mocks')}>
              <i className="bi bi-stopwatch" aria-hidden="true" /> Mock tests
            </button>
            <button type="button" role="tab" aria-selected={view === 'topics'} className={view === 'topics' ? 'is-on' : ''} onClick={() => setView('topics')}>
              <i className="bi bi-bullseye" aria-hidden="true" /> Topic tests <small>10 questions · 10 min</small>
            </button>
          </div>
          {tests && (() => {
            const visibleTests = tests
              .filter((t) => matchesCategory(t, category))
              .sort((a, b) => Number((a.attemptsUsed || 0) > 0) - Number((b.attemptsUsed || 0) > 0));
            return (
              <>
                <div className="apt-notebook-bar">
                  <div className="apt-filter-tabs" role="tablist" aria-label="Filter mock tests by category">
                    {TEST_FILTERS.map(([key, label]) => {
                      const count = tests.filter((t) => matchesCategory(t, key)).length;
                      // Hide empty categories (e.g. GATE in topic tests), unless it is the one selected.
                      if (count === 0 && key !== 'all' && key !== category) return null;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={category === key}
                          className={category === key ? 'is-on' : ''}
                          onClick={() => setCategory(key)}
                        >
                          {label} ({count})
                        </button>
                      );
                    })}
                  </div>
                  <span className="apt-muted">
                    {category === 'all'
                      ? `${tests.length} ${view === 'topics' ? 'topic' : 'mock'} test${tests.length === 1 ? '' : 's'}`
                      : `${visibleTests.length} of ${tests.length} ${view === 'topics' ? 'topic' : 'mock'} tests`}
                  </span>
                </div>
                <div className="apt-test-grid">
                  {visibleTests.length === 0 && (
                    <div className="apt-empty">
                      <i className="bi bi-stopwatch" aria-hidden="true" />
                      <h2>No tests in this category</h2>
                      <p className="apt-muted">Try selecting another category or view all mock tests.</p>
                    </div>
                  )}
                  {visibleTests.map((t) => {
                    const attempted = (t.attemptsUsed || 0) > 0;
                    return (
                    <article key={t.id} id={`test-${t.slug}`} className={`apt-test${attempted ? ' is-attempted' : ''}${t.slug === sharedSlug ? ' is-shared' : ''}`}>
                      <div className="apt-test-head">
                        <h2>{t.title}</h2>
                        <ShareButton
                          className="apt-test-share"
                          label="Share"
                          title={`${t.title} · CodeSphere mock test`}
                          text={`${t.questionCount} questions in ${t.durationMinutes} min. Take it here`}
                          path={`/aptitude/tests?test=${encodeURIComponent(t.slug)}`}
                        />
                      </div>
                      <p className="apt-muted">{t.description}</p>
                      <ul className="apt-test-facts">
                        <li><i className="bi bi-list-ol" aria-hidden="true" /> {t.questionCount} questions</li>
                        <li><i className="bi bi-clock" aria-hidden="true" /> {t.durationMinutes} min</li>
                        <li><i className="bi bi-plus-slash-minus" aria-hidden="true" /> {marking(t)}</li>
                        <li><i className="bi bi-arrow-repeat" aria-hidden="true" /> {t.maxAttempts ? `${t.attemptsUsed}/${t.maxAttempts} attempts` : 'Unlimited attempts'}</li>
                      </ul>
                      {t.sections.length > 1 && <div className="apt-chips">{t.sections.map((s) => <span key={s.name}>{s.name} · {s.count}</span>)}</div>}
                      <div className="apt-test-foot">
                        {t.bestScore != null ? <span className="apt-best">Best: <b>{t.bestScore}</b></span> : <span />}
                        <div className="apt-test-actions">
                          {t.lastAttempt && <Link to={`/aptitude/results/${t.lastAttempt}`} className="apt-btn">Last result</Link>}
                          {action(t)}
                        </div>
                      </div>
                    </article>
                    );
                  })}
                </div>
              </>
            );
          })()}
          {!tests && (
            <div className="apt-test-grid">
              {Array.from({ length: 4 }, (_, i) => <div key={i} className="apt-test apt-skeleton tall" />)}
            </div>
          )}

          {user && attempts.length > 0 && (
            <section id="previous" className="apt-section">
              <div className="apt-section-head"><h2>Previous tests</h2></div>
              <div className="apt-table-wrap">
                <table className="apt-table">
                  <thead><tr><th>Test</th><th>Date</th><th>Score</th><th>Correct / Wrong / Skipped</th><th /></tr></thead>
                  <tbody>
                    {attempts.map((a) => (
                      <tr key={a.id}>
                        <td>{a.test?.title || 'Removed test'}{a.number > 1 && <small> · attempt {a.number}</small>}{a.status === 'auto-submitted' && <small> · time ran out</small>}</td>
                        <td>{formatDate(a.submittedAt)}</td>
                        <td><b>{a.score}</b> / {a.maxScore}</td>
                        <td>{a.correctCount} / {a.wrongCount} / {a.skippedCount}</td>
                        <td><Link to={`/aptitude/results/${a.id}`}>Review</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {confirm && (
          <div className="apt-modal" role="dialog" aria-modal="true" aria-labelledby="apt-start-title">
            <div className="apt-modal-card">
              <h2 id="apt-start-title">{confirm.title}</h2>
              <ul className="apt-rules">
                <li>{confirm.questionCount} questions in {confirm.durationMinutes} minutes. The timer starts now and keeps running if you close the page.</li>
                <li>Marking: {marking(confirm)} per question. Unanswered questions score 0.</li>
                <li>Answers save automatically. You can change them and mark questions for review.</li>
                <li>When time runs out, the test is submitted for you.</li>
              </ul>
              <div className="apt-modal-actions">
                <button type="button" className="apt-btn" onClick={closeConfirm} disabled={starting}>Cancel</button>
                <button type="button" className="apt-btn apt-btn-primary" onClick={start} disabled={starting}>{starting ? 'Starting…' : 'Begin test'}</button>
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
