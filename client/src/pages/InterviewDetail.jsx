import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MemberLink from '../components/MemberLink';
import ShareButton from '../components/ShareButton';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { KINDS, RESULTS, STATUS } from '../lib/interviews';
import { useSeo } from '../lib/seo';
import '../css/Recruitments.css';
import '../css/Interviews.css';

export default function InterviewDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState({ id: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const x = loaded.id === id ? loaded.x : null;
  useSeo({ title: x ? `${x.company}: ${x.role}` : 'Interview experience', path: `/interviews/${id}`, noindex: true });

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/interviews/${id}`)
      .then((r) => {
        if (cancelled) return;
        setLoaded({ id, x: r.experience });
        setError('');
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const act = async (work) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const helpful = () => act(async () => {
    const r = await apiRequest(`/interviews/${id}/helpful`, { method: 'POST', body: JSON.stringify({ helpful: !x.markedHelpful }) });
    setLoaded({ id, x: { ...x, ...r } });
  });
  const remove = () => {
    if (!window.confirm('Delete this interview experience? This can’t be undone.')) return;
    act(async () => {
      await apiRequest(`/interviews/${id}`, { method: 'DELETE' });
      navigate(x.mine ? '/interviews?mine=1' : '/interviews', { replace: true });
    });
  };

  const admin = user?.role === 'admin' || user?.staffRoles?.includes('admin');

  return (
    <>
      <Navbar />
      <main className="rec-page">
        {x && (
          <header className="rec-detail-hero">
            <div className="container iv-body rec-detail-head">
              <Link to="/interviews" className="rec-back"><i className="bi bi-arrow-left" aria-hidden="true" /> Interview experiences</Link>
              <div className="rec-org">{x.company}</div>
              <h1>{x.role}</h1>
              <div className="rec-chips"><span>{KINDS[x.kind]}</span><span>{x.year}</span><span>{RESULTS[x.result]}</span></div>
              <div className="iv-by">
                <span>{x.mine ? 'Written by you' : x.author ? <>Written by <MemberLink user={x.author} /></> : 'The writer’s name is hidden'}</span>
                {x.helpful > 0 && <span>{x.helpful} found it helpful</span>}
              </div>
            </div>
          </header>
        )}
        <div className="container rec-body iv-body">
          {error && <p className="rec-error" role="alert">{error}</p>}
          {!x && (error ? <Link to="/interviews" className="rec-btn">See all experiences</Link> : <p className="rec-muted">Loading…</p>)}
          {x && (
            <>
              {x.mine && x.status !== 'published' && (
                <p className="rec-callout warn"><strong>{STATUS[x.status]}.</strong> {x.note || 'Only you and the admins can see it until it’s approved.'}</p>
              )}
              {x.mine && x.anonymous && <p className="rec-muted">Your name is hidden from readers. Admins can see it.</p>}
              <section className="rec-section">
                <h2>Rounds</h2>
                <ol className="rec-timeline">
                  {x.rounds.map((r, i) => (
                    <li key={i}>
                      <span className="rec-step-num" aria-hidden="true">{i + 1}</span>
                      <div><strong>{r.name}</strong><p className="iv-text">{r.about}</p></div>
                    </li>
                  ))}
                </ol>
              </section>
              {x.questions && <section className="rec-section"><h2>Questions asked</h2><p className="iv-text">{x.questions}</p></section>}
              {x.tips && <section className="rec-section"><h2>Tips</h2><p className="iv-text">{x.tips}</p></section>}
              <div className="iv-actions">
                {user?.role === 'user' && !x.mine && (
                  <button type="button" className={`rec-btn ${x.markedHelpful ? '' : 'rec-btn-primary'}`} aria-pressed={x.markedHelpful} onClick={helpful} disabled={busy}>
                    <i className={`bi ${x.markedHelpful ? 'bi-hand-thumbs-up-fill' : 'bi-hand-thumbs-up'}`} aria-hidden="true" /> {x.markedHelpful ? 'You found this helpful' : 'This helped me'}
                  </button>
                )}
                {x.mine && <Link to={`/interviews/${id}/edit`} className="rec-btn">Edit</Link>}
                {(!x.mine || x.status === 'published') && <ShareButton title={`${x.company} interview: ${x.role}`} path={`/interviews/${id}`} />}
                {(x.mine || admin) && <button type="button" className="rec-btn danger" onClick={remove} disabled={busy}>Delete</button>}
              </div>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
