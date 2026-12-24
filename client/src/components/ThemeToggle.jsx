import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { versionById } from '../lib/theme';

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

const AdminOnlyTag = () => (
  <span className="theme-menu-tag" title="Turned off for everyone else. Turn it on in Admin → Site versions.">Admins only</span>
);

// Inline list for the phone menu: one row per version.
function VersionList({ versions, version, setVersion }) {
  return (
    <div className="theme-version-list" role="radiogroup" aria-label="Site version">
      {versions.map((v) => (
        <button
          key={v.id}
          type="button"
          role="radio"
          aria-checked={v.id === version}
          className={`theme-version-option ${v.id === version ? 'is-current' : ''}`}
          onClick={() => setVersion(v.id)}
          // Icon only: the name stays as the accessible label and tooltip.
          aria-label={v.live ? v.label : `${v.label} (admins only)`}
          title={v.live ? v.label : `${v.label}: turned off for everyone else`}
        >
          <i className={`bi ${v.icon}`} aria-hidden="true" />
          {!v.live && <i className="bi bi-lock-fill theme-version-lock" aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

// Switch between the site versions this visitor may use (Default, Christmas,
// Winter, …). Hidden when only one is available.
export default function ThemeToggle({ compact = false, withLabel = false }) {
  const { version, versions, setVersion } = useTheme();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        wrapRef.current?.querySelector('.theme-toggle')?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (versions.length < 2) return null;
  if (withLabel) return <VersionList versions={versions} version={version} setVersion={setVersion} />;

  const current = versionById(version);
  const pick = (id) => {
    setVersion(id);
    setOpen(false);
  };

  return (
    <div className="theme-switch" ref={wrapRef}>
      <button
        type="button"
        className={`theme-toggle ${compact ? 'is-compact' : ''} ${version !== 'default' ? 'is-on' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Site version: ${current.label}. Change version`}
        title={`Site version: ${current.label}`}
      >
        <i className={`bi ${current.icon}`} aria-hidden="true" />
      </button>

      {open && (
        <div className="theme-menu" id={menuId} role="menu" aria-label="Site version">
          <div className="theme-menu-head">Site version</div>
          {versions.map((v) => (
            <button
              key={v.id}
              type="button"
              role="menuitemradio"
              aria-checked={v.id === version}
              className={`theme-menu-item ${v.id === version ? 'is-current' : ''}`}
              onClick={() => pick(v.id)}
            >
              <i className={`bi ${v.icon}`} aria-hidden="true" />
              <span className="theme-menu-label">{v.label}</span>
              {!v.live && <AdminOnlyTag />}
              {v.id === version && <i className="bi bi-check2 theme-menu-check" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
