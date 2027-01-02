import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { apiRequest } from '../lib/api';
import { BTECH, FIELDS, FIELD_TAGS, MODES, YEARS, deadlineDay, yearsText } from '../lib/opportunities';
import { useSeo } from '../lib/seo';
import { formatDate, timeAgo } from '../lib/time';
import '../css/Recruitments.css';
import '../css/Opportunities.css';

const STALE_MS = 3 * 24 * 60 * 60 * 1000;
const TYPING_MS = 300;

// What the server finds for these filters, a page at a time.
function useSearch(part, filter) {
  const [state, setState] = useState({ data: null, error: '', busy: true });
  const [tries, setTries] = useState(0);
  const latest = useRef(0);
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value)).toString();

  const ask = useCallback(async (page) => {
    const id = ++latest.current; // an older answer that arrives late is dropped
    setState((s) => ({ ...s, error: '', busy: true }));
    try {
      const answer = await apiRequest(`/opportunities/${part}?${query}${query ? '&' : ''}page=${page}`);
      if (id !== latest.current) return;
      setState((s) => ({ data: { ...answer, page, items: page > 1 ? [...s.data.items, ...answer.items] : answer.items }, error: '', busy: false }));
    } catch (e) {
      if (id === latest.current) setState((s) => ({ ...s, error: e.status ? e.message : 'No connection. Check your internet and try again.', busy: false }));
    }
  }, [part, query]);

  useEffect(() => {
    const wait = setTimeout(() => ask(1), latest.current ? TYPING_MS : 0);
    return () => clearTimeout(wait);
  }, [ask, tries]);

  return { ...state, more: () => ask(state.data.page + 1), retry: () => setTries((n) => n + 1) };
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
    ['Location', x.location],
    ['Year', yearsText(x.years)],
    x.pay && ['Pay', x.pay],
    ['Eligibility', x.eligibility || 'Not stated. Check the original listing.'],
    x.postedAt && ['Posted', formatDate(x.postedAt)],
    closing && ['Deadline', <strong key="d" className={closing.soon ? 'op-urgent' : ''}>{closing.date} ({closing.left})</strong>],
    !closing && x.note && ['Status', x.note],
  ].filter(Boolean);
  return (
    <article className="rec-card op-card">
      <div className="rec-card-body">
        <p className="rec-org">{x.organisation}</p>
        <h2>{x.title}</h2>
        <div className="rec-chips">
          <span className={`op-mode ${x.mode}`}>{MODES[x.mode]}</span>
          {x.fields.map((field) => <span key={field}>{FIELD_TAGS[field]}</span>)}
          {x.kind === 'programme' && <span>Official programme</span>}
        </div>
        <dl className="op-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {now - new Date(x.confirmedAt) > STALE_MS && <p className="op-stale">The source couldn’t be read lately. Last confirmed {formatDate(x.confirmedAt)}.</p>}
        <Original href={x.url} title={`${x.title} at ${x.organisation}`}>{{ programme: 'Official page', portal: 'View on AICTE portal' }[x.kind] || 'Original listing'}</Original>
      </div>
    </article>
  );
}

const BTECH_ICONS = { open: 'bi-check-circle-fill', guided: 'bi-journal-check', none: 'bi-question-circle' };

// The label, and the words on the professor's own page that it rests on.
function BtechLabel({ btech, name }) {
  return (
    <div className={`op-btech ${btech.label}`}>
      <p><i className={`bi ${BTECH_ICONS[btech.label]}`} aria-hidden="true" /> {BTECH[btech.label]}</p>
      {btech.quote && <blockquote>“{btech.quote}” <a href={btech.url} target="_blank" rel="noopener noreferrer">Source<span className="visually-hidden"> for {name} (opens another website)</span></a></blockquote>}
    </div>
  );
}

function ProfessorCard({ x }) {
  return (
    <article className="rec-card op-card">
      <div className="rec-card-body">
        <p className="rec-org">{x.institute}</p>
        <h2>{x.name}</h2>
        <p>{[x.title, x.department].filter(Boolean).join(', ')}</p>
        <div className="rec-chips">{x.fields.map((field) => <span key={field}>{FIELD_TAGS[field]}</span>)}</div>
        <BtechLabel btech={x.btech} name={x.name} />
        <div>
          <h3 className="op-label">Research interests</h3>
          {x.interests.length ? <ul className="op-interests">{x.interests.slice(0, 6).map((interest) => <li key={interest}>{interest}</li>)}</ul> : <p>Not stated on the pages checked</p>}
        </div>
        <dl className="op-facts">
          {x.email && <div><dt>Email</dt><dd className="op-as-written">{x.email.includes('@') ? <a href={`mailto:${x.email}`}>{x.email}</a> : x.email}</dd></div>}
          {x.phone && <div><dt>Office</dt><dd>{x.phone}</dd></div>}
          {!x.email && !x.phone && <div><dt>Contact</dt><dd>See the official page</dd></div>}
          {x.linkedin && <div><dt>LinkedIn</dt><dd><a href={x.linkedin} target="_blank" rel="noopener noreferrer">Linked from their official page<span className="visually-hidden">: {x.name} (opens another website)</span></a></dd></div>}
        </dl>
        <p className="op-stale">Checked on the official page {formatDate(x.checkedAt)}</p>
        <Original href={x.url} title={x.name}>Official profile</Original>
      </div>
    </article>
  );
}

// The count, the cards and "Show more", or why there are none.
function Results({ list, noun, onClear, children }) {
  const grid = useRef(null);
  const { data, error, busy, more, retry } = list;
  const shown = data?.items.length || 0;
  const focusAt = useRef(0);
  useEffect(() => {
    // After "Show more", keep keyboard users where the new cards start.
    if (focusAt.current && shown > focusAt.current) grid.current?.children[focusAt.current]?.querySelector('a')?.focus({ preventScroll: true });
    focusAt.current = 0;
  }, [shown]);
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
  const number = (n) => n.toLocaleString('en-IN');
  return (
    <>
      <p className="op-count" role="status">
        {data.found === data.all ? `${number(data.all)} ${noun}${data.all === 1 ? '' : 's'}` : `${number(data.found)} of ${number(data.all)} ${noun}s`}
        {data.updatedAt && <>. Last updated <time dateTime={data.updatedAt} title={new Date(data.updatedAt).toLocaleString('en-IN')}>{timeAgo(data.updatedAt)}</time></>}
      </p>
      {!data.found && (
        <div className="rec-empty">
          <h2>{data.all ? `No ${noun}s match` : `No ${noun}s right now`}</h2>
          <p className="rec-muted">{data.all ? 'Try another word or fewer filters.' : 'This list is checked regularly. Come back soon.'}</p>
          {data.all > 0 && <button type="button" className="rec-btn" onClick={onClear}>Clear search and filters</button>}
        </div>
      )}
      <div className="rec-grid op-grid" ref={grid} aria-busy={busy}>{data.items.map(children)}</div>
      {data.more && <button type="button" className="rec-btn op-more" disabled={busy} onClick={() => { focusAt.current = shown; more(); }}>{busy ? 'Loading…' : `Show more (${number(data.found - shown)} left)`}</button>}
    </>
  );
}

const ANY_FIELD = [['', 'All fields'], ...Object.entries(FIELDS)];
const NO_INTERNSHIP_FILTER = { q: '', field: '', year: '', mode: '', sort: '' };
const NO_PROFESSOR_FILTER = { q: '', field: '', institute: '', btech: '' };

function Internships() {
  const [filter, setFilter] = useState(NO_INTERNSHIP_FILTER);
  const list = useSearch('internships', filter);
  const [now] = useState(() => Date.now());
  const set = (key) => (value) => setFilter((f) => ({ ...f, [key]: value }));
  return (
    <>
      <div className="op-filters" role="search" aria-label="Internships">
        <Search value={filter.q} onChange={set('q')} placeholder="Role, company or city" />
        <Choice label="Field" value={filter.field} onChange={set('field')} options={ANY_FIELD} />
        <Choice label="Work mode" value={filter.mode} onChange={set('mode')} options={[['', 'All'], ...Object.entries(MODES)]} />
        <Choice label="Year of study" value={filter.year} onChange={set('year')} options={[['', 'All years'], ...Object.entries(YEARS), ['none', 'Year not stated']]} />
        <Choice label="Sort by" value={filter.sort} onChange={set('sort')} options={[['', 'Remote first'], ['deadline', 'Deadline'], ['newest', 'Newest']]} />
      </div>
      <p className="rec-muted small">Undergraduate internships in India. On AICTE’s portal, employers write their own listings, so check the employer first. Don’t pay anyone for an internship.</p>
      <Results list={list} noun="internship" onClear={() => setFilter(NO_INTERNSHIP_FILTER)}>
        {(x) => <InternshipCard key={x.id} x={x} now={now} />}
      </Results>
    </>
  );
}

const GROUPS = { IIT: 'IITs', NIT: 'NITs', IISc: 'IISc', IIIT: 'IIITs' };

function Professors() {
  const [filter, setFilter] = useState(NO_PROFESSOR_FILTER);
  const list = useSearch('professors', filter);
  const set = (key) => (value) => setFilter((f) => ({ ...f, [key]: value }));
  const institutes = list.data?.institutes || [];
  return (
    <>
      <div className="op-filters" role="search" aria-label="Professors">
        <Search value={filter.q} onChange={set('q')} placeholder="Name or research interest" />
        <Choice label="Field" value={filter.field} onChange={set('field')} options={ANY_FIELD} />
        <label className="op-control">
          <span>Institute</span>
          <select value={filter.institute} onChange={(e) => set('institute')(e.target.value)}>
            <option value="">All institutes</option>
            {Object.entries(GROUPS).map(([group, label]) => (
              <optgroup key={group} label={label}>
                {institutes.filter((x) => x.group === group).map((x) => <option key={x.name} value={x.name}>{x.name} ({x.count})</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <Choice label="BTech students" value={filter.btech} onChange={set('btech')} options={[['', 'All'], ...Object.entries(BTECH)]} />
      </div>
      <p className="rec-muted small">Details come from each institute’s own pages. “Not confirmed” means those pages don’t mention BTech students, not that the professor says no. Read a professor’s recent work before you write to them.</p>
      <Results list={list} noun="professor" onClear={() => setFilter(NO_PROFESSOR_FILTER)}>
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
    description: 'Undergraduate engineering internships in India, remote first, and professors at IITs, NITs, IISc and IIITs with their research interests and whether they guide BTech students.',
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
              <p>Undergraduate engineering internships in India, and professors at IITs, NITs, IISc and IIITs with their research interests.</p>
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
