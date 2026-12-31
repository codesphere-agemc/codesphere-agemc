import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { carriedRiddle } from '../lib/hunt';
import { useHunt } from '../lib/useHunt';
import '../css/Hunt.css';

const QUIET = /^\/(2027|hunt|login|register|reset-password|admin|certificate|p\/|check-in|aptitude\/exam)/;

// The riddle a member is working on, kept in view while they look around the
// site. It starts with "Go looking" on the hunt page.
export default function HuntCarry() {
  const { pathname } = useLocation();
  const day = carriedRiddle();
  return day && !QUIET.test(pathname) ? <Riddle day={day} /> : null;
}

function Riddle({ day }) {
  const { hunt } = useHunt();
  const [gone, setGone] = useState(false);
  const clue = hunt?.days.find((d) => d.day === day);
  if (gone || !hunt?.signedIn || !clue?.open || clue.solved) return null;
  return (
    <aside className="hu-carry" aria-label="The riddle you are working on">
      <p><b>Clue {day}</b> {clue.riddle} <span>Look for {'{ ? }'} at the edge of the page.</span></p>
      <button type="button" onClick={() => { carriedRiddle(null); setGone(true); }} aria-label="Put the riddle away"><i className="bi bi-x-lg" aria-hidden="true" /></button>
    </aside>
  );
}
