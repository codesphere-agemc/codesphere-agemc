import { useEffect, useRef, useState } from 'react';
import { calm } from '../lib/birthday';
import { throwConfetti } from '../lib/confetti';
import '../css/Birthday.css';

const CANDLES = [
  { x: 64, color: '#3C8FD0' }, { x: 92, color: '#F2B33D' }, { x: 120, color: '#F05A36' }, { x: 148, color: '#2BB39A' }, { x: 176, color: '#8A6BE0' },
];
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
          <ellipse cx="120" cy="176" rx="108" ry="10" fill="#C9D8E6" />
          <ellipse cx="120" cy="172" rx="108" ry="10" fill="#EEF5FB" />
          <path d="M28 124h184v40a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8z" fill="#8A4B32" />
          <path d="M28 140h184v9H28z" fill="#FFE3D6" />
          <path d="M24 118a10 10 0 0 1 10-10h172a10 10 0 0 1 10 10v10c0 12-15 12-15 0 0 18-19 18-19 2 0 12-18 12-18-1 0 20-20 20-20 1 0 12-17 12-17 0 0 17-19 17-19 0 0 12-18 12-18 0 0 19-20 19-20 1 0 11-17 11-17-2 0 15-17 15-17-1z" fill="#FFB3BF" />
          <path d="M46 84h148v26H46z" fill="#A65B3D" />
          <path d="M42 80a9 9 0 0 1 9-9h138a9 9 0 0 1 9 9v7c0 11-14 11-14 0 0 15-17 15-17 1 0 11-16 11-16 0 0 17-18 17-18 0 0 11-15 11-15 0 0 15-17 15-17 0 0 11-15 11-15 0 0 15-16 15-16-1 0 11-14 11-14 0z" fill="#FFF6EE" />
          {[[58, 157], [92, 160], [126, 156], [160, 160], [192, 157]].map(([x, y], i) => <circle key={x} cx={x} cy={y} r="4" fill={CANDLES[i].color} />)}
          {CANDLES.map((c, i) => (
            <g key={c.x} className={out.includes(i) ? 'is-out' : ''}>
              <rect x={c.x - 4} y="38" width="8" height="35" rx="2" fill={c.color} />
              <path d={`M${c.x - 4} 50l8-6v6l-8 6zM${c.x - 4} 64l8-6v6l-8 6z`} fill="#fff" opacity=".65" />
              <path d={`M${c.x} 38v-5`} stroke="#5B4636" strokeWidth="1.6" />
              <g className="bday-flame" style={{ '--i': i, transformOrigin: `${c.x}px 34px` }}>
                <path d={`M${c.x} 10c7 9 8 13 8 17a8 8 0 0 1-16 0c0-4 1-8 8-17z`} fill="#FF9A3D" />
                <path d={`M${c.x} 19c3 4 4 7 4 9a4 4 0 0 1-8 0c0-2 1-5 4-9z`} fill="#FFE08A" />
              </g>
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
