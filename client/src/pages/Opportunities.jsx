import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { apiRequest } from '../lib/api';
import { FIELDS, deadlineDay, findInternships, findProfessors } from '../lib/opportunities';
import { useSeo } from '../lib/seo';
import { formatDate, timeAgo } from '../lib/time';
import '../css/Recruitments.css';
import '../css/Opportunities.css';

const EACH = 24;
const STALE_MS = 3 * 24 * 60 * 60 * 1000;

// Loads one of the two lists, with a way to try again.
function useList(part) {
  const [state, setState] = useState({ data: null, error: '' });
  const load = useCallback(() => apiRequest(`/opportunities/${part}`)
    .then((data) => setState({ data, error: '' }))
    .catch((e) => setState({ data: null, error: e.status ? e.message : 'No connection. Check your internet and try again.' })), [part]);
  useEffect(() => { load(); }, [load]);
  const retry = () => {
    setState({ data: null, error: '' });
    load();
  };
  return { ...state, retry };
}

function Choice({ label, value, onChange, options }) {
  return (
    <label className="op-control">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
    </label>
  );
}

function Search({ value, onChange, placeholder }) {
  return (
    <label className="op-control op-search">
      <span>Search</span>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={60} />
    </label>
  );
}

function Original({ href, children, title }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="rec-btn op-link">
      {children}<span className="visually-hidden">: {title} (opens another website)</span>
      <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
    </a>
  );
}

function InternshipCard({ x, now }) {
  const closing = deadlineDay(x.deadline, now);
  const facts = [
    ['Location', x.remote && !/remote/i.test(x.location) ? `Remote: ${x.location}` : x.location || 'Not stated'],
    x.pay && ['Pay', x.pay],
    ['Eligibility', x.eligibility || 'Check eligibility'],
    x.postedAt ? ['Posted', formatDate(x.postedAt)] : ['Added here', formatDate(x.firstSeenAt)],
    closing && ['Deadline', <strong key="d" className={closing.soon ? 'op-urgent' : ''}>{closing.date} ({closing.left})</strong>],
    !closing && x.note && ['Status', x.note],
  ].filter(Boolean);
  return (
    <article className="rec-card op-card">
      <div className="rec-card-body">
        <p className="rec-org">{x.organisation}</p>
        <h2>{x.title}</h2>
        <div className="rec-chips">
          {x.fields.map((field) => <span key={field}>{field}</span>)}
          {x.remote && <span>Remote</span>}
          {x.kind === 'programme' && <span>Official programme</span>}
        </div>
        <dl className="op-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {now - new Date(x.confirmedAt) > STALE_MS && <p className="op-stale">The source couldn’t be read lately. Last confirmed {formatDate(x.confirmedAt)}.</p>}
        <Original href={x.url} title={`${x.title} at ${x.organisation}`}>{x.kind === 'programme' ? 'Official page' : 'Original listing'}</Original>
      </div>
    </article>
  );
}

function ProfessorCard({ x }) {
  return (
    <article className="rec-card op-card">
      <div className="rec-card-body">
        <p className="rec-org">{x.university}</p>
        <h2>{x.name}</h2>
        <p>{x.title}, {x.department}</p>
        <div className="rec-chips"><span>{x.field}</span></div>
        <div>
          <h3 className="op-label">Research interests</h3>
          <ul className="op-interests">{x.interests.map((interest) => <li key={interest}>{interest}</li>)}</ul>
        </div>
        <p className="op-stale">Checked on the official page {formatDate(x.checkedAt)}</p>
        <Original href={x.url} title={x.name}>Official profile</Original>
      </div>
    </article>
  );
}

// The count, the cards and "Show more", or why there are none.
function Results({ list, found, noun, onClear, children }) {
  const [shown, setShown] = useState(EACH);
  const grid = useRef(null);
  const { data, error, retry } = list;
  if (error) {
    return (
      <div className="rec-empty" role="alert">
        <h2>The {noun}s didn’t load</h2>
        <p className="rec-muted">{error}</p>
        <button type="button" className="rec-btn rec-btn-primary" onClick={retry}>Try again</button>
      </div>
    );
  }
  if (!data) return <p className="rec-muted" role="status">Loading {noun}s…</p>;
  const more = () => {
    setShown(shown + EACH);
    // Keep keyboard users where the new cards start.
    setTimeout(() => grid.current?.children[shown]?.querySelector('a')?.focus({ preventScroll: true }));
  };
  return (
    <>
      <p className="op-count" role="status">
        {found.length === data.items.length ? `${found.length} ${noun}${found.length === 1 ? '' : 's'}` : `${found.length} of ${data.items.length} ${noun}s`}
        {data.updatedAt && <>. Last updated <time dateTime={data.updatedAt} title={new Date(data.updatedAt).toLocaleString('en-IN')}>{timeAgo(data.updatedAt)}</time></>}
      </p>
      {!found.length && (
        <div className="rec-empty">
          <h2>{data.items.length ? `No ${noun}s match` : `No ${noun}s right now`}</h2>
          <p className="rec-muted">{data.items.length ? 'Try another word or fewer filters.' : 'This list is checked regularly. Come back soon.'}</p>
          {data.items.length > 0 && <button type="button" className="rec-btn" onClick={onClear}>Clear search and filters</button>}
        </div>
      )}
      <div className="rec-grid op-grid" ref={grid}>{found.slice(0, shown).map(children)}</div>
      {found.length > shown && <button type="button" className="rec-btn op-more" onClick={more}>Show more ({found.length - shown} left)</button>}
    </>
  );
}

const ANY_FIELD = [['', 'All fields'], ...Object.entries(FIELDS)];
const NO_INTERNSHIP_FILTER = { q: '', field: '', place: '', remote: '', sort: 'deadline' };
const NO_PROFESSOR_FILTER = { q: '', field: '', university: '' };

function Internships() {
  const list = useList('internships');
  const [filter, setFilter] = useState(NO_INTERNSHIP_FILTER);
  const [now] = useState(() => Date.now());
  const set = (key) => (value) => setFilter((f) => ({ ...f, [key]: value }));
  const found = useMemo(() => findInternships(list.data?.items || [], filter), [list.data, filter]);
  return (
    <>
      <div className="op-filters" role="search" aria-label="Internships">
        <Search value={filter.q} onChange={set('q')} placeholder="Role, company or city" />
        <Choice label="Field" value={filter.field} onChange={set('field')} options={ANY_FIELD} />
        <Choice label="Location" value={filter.place} onChange={set('place')} options={[['', 'Anywhere'], ['india', 'India'], ['abroad', 'Outside India']]} />
        <Choice label="Remote" value={filter.remote} onChange={set('remote')} options={[['', 'Remote or on site'], ['yes', 'Remote only'], ['no', 'On site only']]} />
        <Choice label="Sort by" value={filter.sort} onChange={set('sort')} options={[['deadline', 'Deadline'], ['newest', 'Newest']]} />
      </div>
      <p className="rec-muted small">Jobs outside India usually need a visa or local work rights, and some remote jobs are limited to one country. Check the original listing before you apply.</p>
      <Results key={JSON.stringify(filter)} list={list} found={found} noun="internship" onClear={() => setFilter(NO_INTERNSHIP_FILTER)}>
        {(x) => <InternshipCard key={x.id} x={x} now={now} />}
      </Results>
    </>
  );
}

function Professors() {
  const list = useList('professors');
  const [filter, setFilter] = useState(NO_PROFESSOR_FILTER);
  const set = (key) => (value) => setFilter((f) => ({ ...f, [key]: value }));
  const found = useMemo(() => findProfessors(list.data?.items || [], filter), [list.data, filter]);
  const universities = useMemo(() => [...new Set((list.data?.items || []).map((x) => x.university))].sort(), [list.data]);
  return (
    <>
      <div className="op-filters" role="search" aria-label="Professors">
        <Search value={filter.q} onChange={set('q')} placeholder="Name or research topic" />
        <Choice label="Field" value={filter.field} onChange={set('field')} options={ANY_FIELD} />
        <Choice label="University" value={filter.university} onChange={set('university')} options={[['', 'All universities'], ...universities.map((name) => [name, name])]} />
      </div>
      <p className="rec-muted small">Details come from each university’s own pages. Read a professor’s recent work before you write to them.</p>
      <Results key={JSON.stringify(filter)} list={list} found={found} noun="professor" onClear={() => setFilter(NO_PROFESSOR_FILTER)}>
        {(x) => <ProfessorCard key={x.id} x={x} />}
      </Results>
    </>
  );
}

const TABS = [['internships', 'Internships', Internships], ['professors', 'Professors', Professors]];

// Open internships and professors' research interests. Open to everyone.
export default function Opportunities() {
  useSeo({
    title: 'Internships & Professors',
    description: 'Open internships in AI, CSE, ECE and EE from company job boards and official research programmes, and professors with their research interests.',
    path: '/internships-professors',
  });
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'professors' ? 'professors' : 'internships';
  const open = (id) => setParams(id === 'internships' ? {} : { tab: id }, { replace: true });
  const onKeyDown = (event) => {
    const at = TABS.findIndex(([id]) => id === tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const [id] = TABS[(to + TABS.length) % TABS.length];
    open(id);
    document.getElementById(`op-tab-${id}`)?.focus();
  };
  const Panel = TABS.find(([id]) => id === tab)[2];

  return (
    <>
      <Navbar />
      <main className="rec-page op-page">
        <header className="rec-hero">
          <div className="container rec-hero-inner">
            <div>
              <h1>Internships &amp; Professors</h1>
              <p>Open internships, and professors with their research interests, in AI, computer science, electronics and electrical engineering.</p>
            </div>
          </div>
        </header>
        <div className="container rec-body">
          <div className="rec-seg" role="tablist" aria-label="Show" onKeyDown={onKeyDown}>
            {TABS.map(([id, label]) => (
              <button key={id} id={`op-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="op-panel" tabIndex={tab === id ? 0 : -1} className={tab === id ? 'on' : ''} onClick={() => open(id)}>{label}</button>
            ))}
          </div>
          <section id="op-panel" role="tabpanel" aria-labelledby={`op-tab-${tab}`}><Panel key={tab} /></section>
        </div>
      </main>
      <Footer />
    </>
  );
}
