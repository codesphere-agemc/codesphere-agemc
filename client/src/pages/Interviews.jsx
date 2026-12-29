import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { KINDS, RESULTS, STATUS } from '../lib/interviews';
import { useSeo } from '../lib/seo';
import '../css/Recruitments.css';
import '../css/Interviews.css';

function Card({ x }) {
  return (
    <Link to={x.status === 'returned' ? `/interviews/${x.id}/edit` : `/interviews/${x.id}`} className="rec-card iv-card">
      <div className="rec-card-body">
        <small className="rec-org">{x.company}</small>
        <h2>{x.role}</h2>
        <div className="rec-chips">
          <span>{KINDS[x.kind]}</span><span>{x.year}</span><span>{RESULTS[x.result]}</span>
        </div>
        {x.status && <p><span className={`rec-pill ${x.status === 'published' ? 'open' : x.status === 'returned' ? 'warn' : ''}`}>{STATUS[x.status]}</span></p>}
        {x.note && <p>{x.note}</p>}
        <div className="rec-card-meta">
          <span>{x.rounds} round{x.rounds === 1 ? '' : 's'}</span>
          {x.helpful > 0 && <span>{x.helpful} found it helpful</span>}
          {!x.status && <span>{x.author ? x.author.name : 'Name hidden'}</span>}
        </div>
      </div>
    </Link>
  );
}

// Interview experiences written by members and approved by an admin.
export default function Interviews() {
  useSeo({ title: 'Interview Experiences', path: '/interviews', noindex: true });
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const member = user?.role === 'user';
  const mine = member && params.get('mine') === '1';
  const company = params.get('company') || '';
  const kind = params.get('kind') || '';
  const page = Number(params.get('page')) || 1;
  const [companies, setCompanies] = useState([]);
  const query = new URLSearchParams({ company, kind, page }).toString();
  const path = mine ? '/interviews/mine' : `/interviews?${query}`;
  const [loaded, setLoaded] = useState({ path: '' });
  const data = loaded.path === path ? loaded.data : null;
  const error = loaded.path === path ? loaded.error : '';

  useEffect(() => {
    let cancelled = false;
    apiRequest(path)
      .then((r) => {
        if (cancelled) return;
        setLoaded({ path, data: r });
        if (r.companies) setCompanies(r.companies);
      })
      .catch((e) => !cancelled && setLoaded({ path, error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [path]);

  const go = (next) => setParams(Object.fromEntries(Object.entries({ company, kind, ...next }).filter(([, v]) => v)));
  const items = data?.experiences;

  return (
    <>
      <Navbar />
      <main className="rec-page">
        <header className="rec-hero">
          <div className="container rec-hero-inner">
            <div>
              <h1>Interview experiences</h1>
              <p>What students were asked, round by round, written by the people who sat the interview.</p>
            </div>
            {member && <Link to="/interviews/new" className="rec-btn rec-btn-primary"><i className="bi bi-pencil" aria-hidden="true" /> Write yours</Link>}
          </div>
        </header>

        <div className="container rec-body">
          <div className="rec-filters">
            <div className="rec-seg" role="group" aria-label="Show">
              {[['', 'All'], ...Object.entries(KINDS)].map(([value, label]) => (
                <button key={label} type="button" aria-pressed={!mine && kind === value} className={!mine && kind === value ? 'on' : ''} onClick={() => go({ kind: value })}>{label}</button>
              ))}
              {member && <button type="button" aria-pressed={mine} className={mine ? 'on' : ''} onClick={() => setParams({ mine: '1' })}>Mine</button>}
            </div>
            {!mine && companies.length > 0 && (
              <select className="iv-filter" aria-label="Company" value={company} onChange={(e) => go({ company: e.target.value })}>
                <option value="">Every company</option>
                {companies.map((c) => <option key={c.key} value={c.key}>{c.name} ({c.count})</option>)}
              </select>
            )}
          </div>

          {error && <p className="rec-error" role="alert">{error}</p>}
          {!data && !error && <p className="rec-muted">Loading…</p>}
          {items?.length === 0 && (
            <div className="rec-empty">
              <h2>{mine ? 'You haven’t written one yet' : company || kind ? 'Nothing matches that' : 'No experiences yet'}</h2>
              <p>{!mine && (company || kind) ? 'Try another company or type.' : 'Been to an interview? What you remember helps the next student prepare.'}</p>
              {member && <Link to="/interviews/new" className="rec-btn rec-btn-primary">Write yours</Link>}
            </div>
          )}
          <div className="rec-grid">{items?.map((x) => <Card key={x.id} x={x} />)}</div>

          {data?.pages > 1 && (
            <nav className="iv-pager" aria-label="Pages">
              <button type="button" className="rec-btn" disabled={page <= 1} onClick={() => go({ page: page - 1 })}>Newer</button>
              <span>Page {page} of {data.pages}</span>
              <button type="button" className="rec-btn" disabled={page >= data.pages} onClick={() => go({ page: page + 1 })}>Older</button>
            </nav>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
