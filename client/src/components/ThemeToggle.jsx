import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';

// Pages without the navbar that still get the switch, in the top-right corner.
// (The aptitude exam is left out on purpose: it is a timed, distraction-free page.)
const FLOATING_ON = ['/login', '/register', '/reset-password'];

export function FloatingThemeToggle() {
  const { pathname } = useLocation();
  if (!FLOATING_ON.includes(pathname)) return null;
  return (
    <div className="theme-toggle-floating">
      <ThemeToggle />
    </div>
  );
}

// Snowflake switch between the Winter theme and the normal theme.
export default function ThemeToggle({ compact = false, withLabel = false }) {
  const { winter, toggleWinter } = useTheme();
  return (
    <button
      type="button"
      className={`theme-toggle ${compact ? 'is-compact' : ''} ${withLabel ? 'has-label' : ''} ${winter ? 'is-on' : ''}`}
      onClick={toggleWinter}
      aria-pressed={winter}
      aria-label="Winter theme"
      title={winter ? 'Winter theme is on: switch to the normal theme' : 'Switch to the Winter theme'}
    >
      <i className={`bi ${winter ? 'bi-snow' : 'bi-snow2'}`} aria-hidden="true" />
      {withLabel && <span>{winter ? 'Winter theme: on' : 'Winter theme: off'}</span>}
    </button>
  );
}
