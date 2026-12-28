import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { firstNameOf } from '../lib/birthday';
import { throwConfetti } from '../lib/confetti';
import BirthdayCake from './BirthdayCake';
import '../css/Birthday.css';

const GREETED_KEY = 'codesphere_birthday_greeted';
const greeted = (mark) => {
  try {
    if (mark) localStorage.setItem(GREETED_KEY, mark);
    return localStorage.getItem(GREETED_KEY);
  } catch {
    return null;
  }
};

// Near the edges, so they don't drift over what someone is reading.
const BALLOONS = [
  { x: 1.5, size: 54, color: '#F05A36', time: 34, wait: 0 },
  { x: 93, size: 60, color: '#3C8FD0', time: 38, wait: -6 },
  { x: 6, size: 44, color: '#F2B33D', time: 42, wait: -17 },
  { x: 96.5, size: 42, color: '#FF8FA3', time: 33, wait: -20 },
  { x: 3.5, size: 48, color: '#8A6BE0', time: 39, wait: -29 },
  { x: 90, size: 40, color: '#2BB39A', time: 44, wait: -33 },
];

// What a member sees on their birthday, on every page but timed tests and
// check-in: balloons all day, and a greeting with a cake on the first visit.
export default function BirthdayParty({ day }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(() => greeted() !== `${user.id}-${day}`);
  const close = () => {
    greeted(`${user.id}-${day}`);
    setOpen(false);
  };
  return createPortal(
    <>
      <div className="bday-balloons" aria-hidden="true">
        {BALLOONS.map((b) => (
          <svg key={b.x} className="bday-balloon" viewBox="0 0 60 130" width={b.size} style={{ left: `${b.x}%`, '--time': `${b.time}s`, '--wait': `${b.wait}s` }} focusable="false">
            <path d="M30 74c-8 14 9 24 0 38s3 12 0 18" fill="none" stroke="#8FA3B5" strokeWidth="1.4" />
            <path d="M25 76l5-7 5 7z" fill={b.color} />
            <path d="M30 2c16 0 27 12 27 30 0 20-15 38-27 38S3 52 3 32C3 14 14 2 30 2z" fill={b.color} />
            <path d="M15 32c0-10 5-17 12-20" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".5" />
          </svg>
        ))}
      </div>
      {open && !user.needsDetails && <Greeting name={firstNameOf(user)} onClose={close} />}
    </>,
    document.body,
  );
}

function Greeting({ name, onClose }) {
  const card = useRef(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    const before = document.body.style.overflow;
    const focused = document.activeElement;
    document.body.style.overflow = 'hidden';
    card.current?.focus();
    throwConfetti();
    const onKey = (e) => {
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab' || !card.current) return;
      const items = card.current.querySelectorAll('a[href], button:not([disabled])');
      const [first, last] = [items[0], items[items.length - 1]];
      const inside = card.current.contains(document.activeElement) && document.activeElement !== card.current;
      if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener('keydown', onKey);
      focused?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <div className="bday-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={card} className="bday-greeting" role="dialog" aria-modal="true" aria-labelledby="bday-title" aria-describedby="bday-lead" tabIndex={-1} data-snowless>
        <button type="button" className="bday-close" onClick={onClose} aria-label="Close"><i className="bi bi-x-lg" aria-hidden="true" /></button>
        <h2 id="bday-title">Happy birthday, {name}!</h2>
        <p id="bday-lead">Everything you do on CodeSphere today earns triple XP, until midnight.</p>
        <BirthdayCake />
        <Link className="bday-button" to="/user/overview" onClick={onClose}>Go to my dashboard</Link>
      </div>
    </div>
  );
}
