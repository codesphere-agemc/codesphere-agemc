import { useState } from 'react';
import { practiceClue } from '../lib/hunt';
import HuntClue from './HuntClue';

// A clue to try before the real ones: the scrap appears at the edge of the hunt
// page, just as it does elsewhere. on: the scrap is out.
export default function HuntPractice({ on, setOn }) {
  const [practice, setPractice] = useState(null); // open in the window
  const [done, setDone] = useState(false);
  return (
    <div className="hu-practice" id="practice">
      <h3>Practice clue</h3>
      <p>{done ? 'Solved. You know how to play now.' : 'Riddle: “I am on the page you are reading, holding on to its edge.”'}</p>
      <button type="button" className="hu-btn" disabled={on} onClick={() => { setDone(false); setOn(true); }}>{done ? 'Try another' : 'Start practice'}</button>
      <p className="hu-quiet" role="status">{on ? 'It is hidden. Find { ? } at the right edge of your screen and tap it.' : 'Anyone can try it. It gives no XP and no piece.'}</p>
      {on && (
        <button type="button" className="hu-scrap" onClick={() => setPractice(practiceClue())}>
          <span aria-hidden="true">{'{ ? }'}</span>
          <span className="visually-hidden">The practice clue is hiding here. Open it.</span>
        </button>
      )}
      {practice && <HuntClue practice={practice} onSolved={() => { setDone(true); setOn(false); }} onClose={() => setPractice(null)} />}
    </div>
  );
}
