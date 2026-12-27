import { useEffect, useMemo, useRef, useState } from 'react';

const WIDTH = 164; // a lantern and the air around it
const HEIGHT = 208;
const SPEED = 24; // px a second

export function Lantern({ wish, mine = false }) {
  const size = wish.text.length > 54 ? 'is-long' : wish.text.length > 26 ? 'is-medium' : '';
  return (
    <span className={`cp-lantern ${size} ${mine ? 'is-mine' : ''}`}>
      <span className="cp-lantern-text">{wish.text}</span>
      <span className="cp-lantern-name">{mine ? 'You' : wish.name}</span>
    </span>
  );
}

// The wishes as lanterns, rising in lanes so that they never cover each other.
// A lantern that leaves the top comes back from below with the next wish.
// Screen readers skip all of this: the page lists every wish in words.
export default function WishSky({ wishes: latest, mineId, launched, onLaunched, paused }) {
  const box = useRef(null);
  const next = useRef(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [turns, setTurns] = useState({}); // slot -> the wish it moved on to
  // Newest first when the page opens. Ones that arrive later join at the end, so
  // the words on a lantern in the air never change.
  const [first] = useState(() => new Map(latest.map((w, i) => [w.id, i])));
  const wishes = useMemo(() => [
    ...latest.filter((w) => first.has(w.id)),
    ...latest.filter((w) => !first.has(w.id)).reverse(),
  ], [latest, first]);

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      // A phone's address bar changes the height all the time: only real changes count.
      setSize((old) => (Math.abs(old.w - width) < 2 && Math.abs(old.h - height) < 120 ? old : { w: width, h: height }));
    });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const slots = useMemo(() => {
    if (!size.w) return [];
    const lanes = Math.max(1, Math.floor(size.w / WIDTH));
    const rows = Math.max(1, Math.floor((size.h + HEIGHT) / (HEIGHT * 1.32)));
    const list = [];
    for (let row = 0; row < rows; row += 1) {
      for (let lane = 0; lane < lanes; lane += 1) {
        const speed = SPEED * (1 + ((lane * 7) % 5) * 0.06); // the same for a whole lane
        const seconds = (size.h + HEIGHT) / speed;
        const place = (row + ((lane * 0.62) % 1)) / rows;
        list.push({ id: `${lane}-${row}`, x: ((lane + 0.5) / lanes) * size.w, seconds, place: place % 1 });
      }
    }
    // Few wishes: spread them over the sky, not along one row.
    return list.map((slot, i) => ({ slot, key: (i * 5) % list.length + i / 1000 })).sort((a, b) => a.key - b.key).map((s) => s.slot);
  }, [size]);

  const shown = slots.slice(0, wishes.length);
  const turn = (index) => {
    if (wishes.length <= shown.length) return;
    if (next.current < shown.length) next.current = shown.length;
    const wish = next.current % wishes.length;
    next.current += 1;
    setTurns((old) => ({ ...old, [index]: wish }));
  };

  return (
    <div className={`cp-sky ${paused ? 'is-paused' : ''}`} ref={box} aria-hidden="true">
      {shown.map((slot, index) => {
        const wish = wishes[(turns[index] ?? index) % wishes.length];
        return (
          <span
            key={slot.id}
            className="cp-rise"
            onAnimationIteration={(e) => { if (e.target === e.currentTarget) turn(index); }}
            style={{ left: slot.x, '--to': `${-(size.h + HEIGHT)}px`, '--still': `${-(size.h + HEIGHT) * slot.place}px`, animationDuration: `${slot.seconds}s`, animationDelay: `${-slot.seconds * slot.place}s` }}
          >
            <Lantern wish={wish} mine={wish.id === mineId} />
          </span>
        );
      })}
      {launched && (
        <span className="cp-launched" style={{ '--to': `${-(size.h + HEIGHT * 1.6)}px` }} onAnimationEnd={(e) => { if (e.target === e.currentTarget) onLaunched(); }}>
          <Lantern wish={launched} mine />
        </span>
      )}
    </div>
  );
}

// One small light far away for every wish, up to sixty.
export function FarLanterns({ count, paused }) {
  const lights = useMemo(() => Array.from({ length: Math.min(count, 60) }, (_, i) => {
    const r = (n) => ((Math.sin((i + 1) * n) * 43758.5453) % 1 + 1) % 1;
    return { left: `${r(12.9) * 100}%`, '--y': `${8 + r(78.2) * 62}%`, '--s': 0.5 + r(37.7), '--x': `${r(9.1) * 60 - 30}px`, animationDuration: `${26 + r(4.3) * 30}s`, animationDelay: `${-r(55.5) * 50}s` };
  }), [count]);
  return <div className={`cp-far ${paused ? 'is-paused' : ''}`} aria-hidden="true">{lights.map((style, i) => <i key={i} style={style} />)}</div>;
}
