import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import '../css/SearchDialog.css';

const WAIT_MS = 250;
const EACH = 4;
// The club's own things first: the study library links to other websites.
const isLast = (group) => Number(group.id === 'library');
const startsWord = (text, word) => new RegExp(`(^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'iu').test(text);

// Pages of the site and the study library are already in the browser.
async function findHere(q, pages) {
  const words = q.split(/\s+/);
  const matches = (text) => words.every((word) => startsWord(text, word));
  const { RESOURCES } = await import('../data/studyResources');
  const titles = new Set(); // some are listed under several subjects
  const library = RESOURCES.filter((r) => matches(r.title) && !titles.has(r.title) && titles.add(r.title));
  return [
    { id: 'pages', label: 'Pages', items: pages.filter((p) => matches(`${p.label} ${p.description || ''}`)).map((p) => ({ title: p.label, detail: p.description, path: p.path })) },
    { id: 'library', label: 'Study library', items: library.slice(0, EACH).map((r) => ({ title: r.title, detail: r.format, url: r.url })) },
  ].filter((group) => group.items.length);
}

function Result({ item, onOpen }) {
  const inside = (
    <>
      <strong>{item.title}</strong>
      {item.detail && <span>{item.detail}</span>}
    </>
  );
  if (item.path) return <Link to={item.path} onClick={onOpen}>{inside}</Link>;
  return <a href={item.url} target="_blank" rel="noopener noreferrer" onClick={onOpen}>{inside}<i className="bi bi-box-arrow-up-right" aria-label="Opens another website" /></a>;
}

// Search over the whole site, opened from the top bar or with Ctrl+K.
export default function SearchDialog({ pages, onClose }) {
  const ref = useRef(null);
  const [text, setText] = useState('');
  const [found, setFound] = useState(null); // { q, groups, error }
  const q = text.trim();
  const ready = q.length >= 2;

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
      dialog.close();
    };
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      const here = await findHere(q, pages).catch(() => []);
      if (stop.signal.aborted) return;
      try {
        const { groups } = await apiRequest(`/search?q=${encodeURIComponent(q)}`, { signal: stop.signal });
        if (!stop.signal.aborted) setFound({ q, groups: [...here, ...groups].sort((a, b) => isLast(a) - isLast(b)), error: '' });
      } catch (e) {
        if (!stop.signal.aborted) setFound({ q, groups: here, error: e.status ? e.message : 'No connection. Showing pages and the study library only.' });
      }
    }, WAIT_MS);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [q, ready, pages]);

  // Up and down move through the results; Enter opens the first.
  const onKeyDown = (event) => {
    const links = [...ref.current.querySelectorAll('.sd-results a')];
    const at = links.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' && at < links.length - 1) {
      event.preventDefault();
      links[at + 1].focus();
    } else if (event.key === 'ArrowUp' && at >= 0) {
      event.preventDefault();
      if (at) links[at - 1].focus();
      else ref.current.querySelector('input').focus();
    }
  };
  const openFirst = (event) => {
    event.preventDefault();
    if (found?.q === q) ref.current.querySelector('.sd-results a')?.click();
  };

  const groups = ready ? found?.groups || [] : [];
  const current = ready && found?.q === q;
  const count = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <dialog ref={ref} className="sd" aria-label="Search CodeSphere" onClose={onClose} onKeyDown={onKeyDown} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sd-panel">
        <form className="sd-bar" role="search" onSubmit={openFirst}>
          <i className="bi bi-search" aria-hidden="true" />
          <input type="search" value={text} maxLength={60} autoFocus autoComplete="off" spellCheck="false" aria-label="Search" placeholder="Search CodeSphere" onChange={(e) => setText(e.target.value)} />
          <button type="button" onClick={onClose}>Close</button>
        </form>
        <div className="sd-results">
          {!ready && <p>Events, materials, projects, forum posts, news and members.</p>}
          {ready && !current && !groups.length && <p>Searching…</p>}
          {current && found.error && <p role="alert">{found.error}</p>}
          {current && !found.error && !count && <p>Nothing found for “{q}”. Try fewer or shorter words.</p>}
          {groups.map((group) => (
            <section key={group.id} aria-label={group.label}>
              <h2>{group.label}</h2>
              <ul>{group.items.map((item) => <li key={item.path || item.url}><Result item={item} onOpen={onClose} /></li>)}</ul>
            </section>
          ))}
        </div>
        <p className="visually-hidden" role="status">{current && !found.error ? `${count} results` : ''}</p>
      </div>
    </dialog>
  );
}
