import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { snowAllowed } from '../lib/theme';
import { useWinterScene } from './WinterHero';

function SnowCanvas({ hidden }) {
  const { canvasRef, fallback } = useWinterScene('snow', hidden);
  if (fallback) return null; // No still image for sparse snow: just leave it out.
  return <canvas ref={canvasRef} className={`winter-snow-layer${hidden ? ' is-hidden' : ''}`} aria-hidden="true" />;
}

// On the home page the hero has its own snowfall, so the page snow only
// fades in once the hero has mostly scrolled away.
function usePastHero(active) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    if (!active) return undefined;
    const check = () => setPast(window.scrollY > window.innerHeight * 0.6);
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, [active]);
  return past;
}

// Snowfall over every page, except where it would get in the way (see
// lib/theme.js).
export default function SnowLayer() {
  const { christmas: winter } = useTheme(); // the Christmas version's aurora look
  const { pathname } = useLocation();
  const home = pathname === '/';
  const pastHero = usePastHero(winter && home);
  if (!winter || !snowAllowed(pathname)) return null;
  return <SnowCanvas hidden={home && !pastHero} />;
}
