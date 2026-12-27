import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dropUnusableLock, getLock, subscribeLock, unlock } from './appLock';

// Covers the whole app while it is locked, and while it is in the background.
export default function LockScreen() {
  const { locked, covered, asking, error } = useSyncExternalStore(subscribeLock, getLock);
  const { logout } = useAuth();
  const navigate = useNavigate();
  const screenRef = useRef(null);
  const shown = locked || covered;

  // Nothing behind it can be reached by a keyboard or screen reader.
  useEffect(() => {
    if (!shown) return undefined;
    const focused = document.activeElement;
    const behind = [...document.body.children].filter((el) => el !== screenRef.current && !el.inert);
    behind.forEach((el) => { el.inert = true; });
    screenRef.current?.focus();
    return () => {
      behind.forEach((el) => { el.inert = false; });
      if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
    };
  }, [shown]);

  if (!shown) return null;

  const signOut = () => {
    dropUnusableLock();
    logout();
    navigate('/login', { replace: true });
  };

  return createPortal(
    <div className="cs-lock" ref={screenRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="CodeSphere is locked">
      <p className="cs-lock-brand">Code<span>Sphere</span></p>
      {locked && (
        <>
          <i className="bi bi-fingerprint" aria-hidden="true" />
          <p>Locked. Use your fingerprint or your phone&apos;s screen lock.</p>
          {error && <p className="cs-lock-error" role="alert">{error}</p>}
          <button type="button" className="cs-update-go" onClick={unlock} disabled={asking}>Unlock</button>
          <button type="button" className="cs-lock-out" onClick={signOut} disabled={asking}>Sign out</button>
        </>
      )}
    </div>,
    document.body,
  );
}
