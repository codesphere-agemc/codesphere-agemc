import { useEffect, useRef, useState } from 'react';
import { fontsReady } from '../lib/canvasText';
import { medalImage, MEDALS } from '../lib/medal';
import '../css/Certificate.css';

const matches = (query) => window.matchMedia?.(query).matches || false;

// A gold, silver or bronze medal (place 1 to 3) to spin with a finger or the
// mouse. three.js loads once it is near the screen. Without WebGL a picture of
// the medal is shown instead.
export default function Medal3D({ place, line = '', caption }) {
  const canvasRef = useRef(null);
  const medal = useRef(null);
  const [ready, setReady] = useState(false);
  const [flat, setFlat] = useState('');
  const name = `${MEDALS[place][0].toUpperCase()}${MEDALS[place].slice(1)} medal`;

  useEffect(() => {
    let gone = false;
    const canvas = canvasRef.current;
    const watch = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      try {
        const [{ createMedal }] = await Promise.all([import('./medalScene'), fontsReady()]);
        if (gone) return;
        medal.current = createMedal(canvas, {
          place, line, still: matches('(prefers-reduced-motion: reduce)'), phone: matches('(max-width: 700px)'), onReady: () => setReady(true),
        });
      } catch {
        if (!gone) setFlat(medalImage(560, place).toDataURL());
      }
    }, { rootMargin: '300px' });
    watch.observe(canvas);
    return () => {
      gone = true;
      watch.disconnect();
      medal.current?.dispose();
      medal.current = null;
    };
  }, [place, line]);

  return (
    <figure className={`md ${ready || flat ? 'is-ready' : ''}`}>
      {flat
        ? <img src={flat} alt={name} width="280" height="280" />
        : <canvas ref={canvasRef} role="img" aria-label={`${name}, First Commit 2027`} />}
      <figcaption>
        <b>{caption || name}</b>
        {!flat && <button type="button" className="hu-btn" disabled={!ready} onClick={() => medal.current?.turn()}>Turn it over</button>}
      </figcaption>
    </figure>
  );
}
