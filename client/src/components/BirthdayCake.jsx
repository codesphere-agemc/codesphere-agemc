import { useEffect, useRef, useState } from 'react';
import { calm } from '../lib/birthday';
import { CAKE, CANDLES, candle, flame } from '../lib/cake';
import { throwConfetti } from '../lib/confetti';
import '../css/Birthday.css';

const shapes = (list) => list.map(([d, fill]) => <path key={d} d={d} fill={fill} />);
const ALL = CANDLES.length;

// A cake whose candles can be blown out, one tap each or all together.
export default function BirthdayCake() {
  const [out, setOut] = useState([]);
  const timer = useRef(0);
  const done = out.length === ALL;
  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => { if (done) throwConfetti(); }, [done]);

  const blow = (i) => setOut((list) => (list.includes(i) ? list : [...list, i]));
  const blowAll = () => {
    clearInterval(timer.current);
    if (calm()) { setOut(CANDLES.map((_, i) => i)); return; }
    let i = 0;
    timer.current = setInterval(() => {
      blow(i);
      i += 1;
      if (i === ALL) clearInterval(timer.current);
    }, 130);
  };
  const relight = () => { clearInterval(timer.current); setOut([]); };

  return (
    <div className="bday-cake">
      <div className="bday-cake-art">
        <svg viewBox="0 0 240 190" aria-hidden="true" focusable="false">
          {shapes(CAKE)}
          {CANDLES.map((c, i) => (
            <g key={c.x} className={out.includes(i) ? 'is-out' : ''}>
              {shapes(candle(c.x, c.color))}
              <g className="bday-flame" style={{ '--i': i, transformOrigin: `${c.x}px 34px` }}>{shapes(flame(c.x))}</g>
              <path className="bday-smoke" d={`M${c.x} 30c-5-6 5-9 0-16s4-8 1-12`} fill="none" stroke="#9FB0C0" strokeWidth="2" strokeLinecap="round" />
            </g>
          ))}
        </svg>
        {CANDLES.map((c, i) => (
          <button key={c.x} type="button" className="bday-candle" style={{ left: `${(c.x / 240) * 100}%` }} disabled={out.includes(i)} onClick={() => blow(i)} aria-label={`Blow out candle ${i + 1}`} />
        ))}
      </div>
      <p className="bday-cake-note" role="status">{done ? 'Your wish is on its way.' : 'Make a wish, then tap the candles.'}</p>
      <button type="button" className="bday-link" onClick={done ? relight : blowAll}>{done ? 'Light them again' : 'Blow them all out'}</button>
    </div>
  );
}
