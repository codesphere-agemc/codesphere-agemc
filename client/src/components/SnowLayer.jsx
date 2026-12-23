import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { snowAllowed } from '../lib/theme';
import { useWinterScene } from './WinterHero';

function SnowCanvas() {
  const { canvasRef, fallback } = useWinterScene('snow');
  if (fallback) return null; // No still image for sparse snow: just leave it out.
  return <canvas ref={canvasRef} className="winter-snow-layer" aria-hidden="true" />;
}

// Light snowfall over every page except the home page (which has its own
// scene) and pages where it would get in the way (see lib/theme.js).
export default function SnowLayer() {
  const { winter } = useTheme();
  const { pathname } = useLocation();
  if (!winter || pathname === '/' || !snowAllowed(pathname)) return null;
  return <SnowCanvas />;
}
