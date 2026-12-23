/* eslint-disable react-refresh/only-export-components */
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { isPhone, lowPower, reducedMotion } from '../lib/theme';

// Mounts a Winter three.js scene on a canvas. three.js and the scene code are
// loaded with import() only when this runs. Weak devices, data-saver mode and
// browsers without WebGL get `fallback` (a still CSS aurora) instead.
export function useWinterScene(mode) {
  const canvasRef = useRef(null);
  const [fallback] = useState(() => lowPower());
  const { festive } = useTheme();

  useEffect(() => {
    if (fallback) return undefined;
    let cancelled = false;
    let scene = null;
    import('./winterScene')
      .then(({ createWinterScene }) => {
        if (cancelled || !canvasRef.current) return;
        scene = createWinterScene(canvasRef.current, { mode, still: reducedMotion(), phone: isPhone(), festive });
      })
      .catch((error) => console.error('Winter scene unavailable:', error));
    return () => {
      cancelled = true;
      scene?.dispose();
    };
  }, [mode, fallback, festive]);

  return { canvasRef, fallback };
}

// Home hero background: snow, aurora and the ice sphere.
export default function WinterHero() {
  const { canvasRef, fallback } = useWinterScene('hero');
  return fallback
    ? <div className="winter-hero-fallback" aria-hidden="true" />
    : <canvas ref={canvasRef} className="winter-hero-canvas" aria-hidden="true" />;
}
