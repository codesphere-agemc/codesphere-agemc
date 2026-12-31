import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { carriedRiddle } from '../lib/hunt';
import { navItems } from '../lib/navItems';

const single = navItems.filter((item) => item.path);
const groups = [...navItems.filter((item) => item.children), { label: 'More', children: single }];

// "Go looking": the riddle and every page in the menu, clue or not. The riddle
// then stays in view on the page they pick (HuntCarry.jsx).
export default function HuntPages({ day, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus(); // not the close button
  }, []);
  return (
    <dialog ref={dialog} tabIndex={-1} className="hu-dialog" aria-labelledby="hu-pages-title" onClose={onClose} onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="hu-dialog-body">
        <header>
          <span>Clue {day.day} of 5</span>
          <button type="button" className="hu-close" onClick={() => dialog.current.close()} aria-label="Close"><i className="bi bi-x-lg" aria-hidden="true" /></button>
        </header>
        <h2 id="hu-pages-title">{day.riddle}</h2>
        <p>Which page does it mean? Go there and look for <span className="hu-mono">{'{ ? }'}</span> at the right edge.</p>
        <div className="hu-pages">
          {groups.map((group) => (
            <section key={group.label} aria-label={group.label}>
              <h3>{group.label}</h3>
              <ul>
                {group.children.map((page) => <li key={page.path}><Link to={page.path} onClick={() => carriedRiddle(day.day)}>{page.label}</Link></li>)}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
}
