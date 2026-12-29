import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import { getLock, reason, setLock, subscribeLock } from './appLock';
import { savedMember, turnOffFingerprint, turnOnFingerprint } from './fingerprint';
import { CodeSphereNative, nativeInfo } from './native';

function Row({ icon, title, text, checked, disabled, onChange }) {
  return (
    <label className="cs-security-row">
      <i className={`bi ${icon}`} aria-hidden="true" />
      <span><strong>{title}</strong><small>{text}</small></span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={onChange} />
    </label>
  );
}

// "App security" in the account menu: app lock and fingerprint sign-in.
export default function SecuritySettings({ onClose }) {
  const { user } = useAuth();
  const memberId = String(user?._id || user?.id || '');
  const { on } = useSyncExternalStore(subscribeLock, getLock);
  const [phone, setPhone] = useState(null); // { supported, screenLock, fingerprint }
  const [saved, setSaved] = useState(() => savedMember()?.id === memberId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const closeRef = useRef(null);

  // Again when they come back from setting up a fingerprint in the phone's settings.
  useEffect(() => {
    let alive = true;
    const look = async () => {
      if (document.hidden) return;
      const { security } = await nativeInfo();
      const info = security ? await CodeSphereNative.securityInfo().catch(() => ({})) : {};
      if (alive) setPhone({ supported: Boolean(security), ...info });
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', look);
    };
  }, []);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (problem) {
      setError(reason(problem));
    } finally {
      setSaved(savedMember()?.id === memberId);
      setBusy(false);
    }
  };

  const toggleFingerprint = () => run(() => (saved ? turnOffFingerprint() : turnOnFingerprint({ id: memberId, name: user?.name || '' })));

  return createPortal(
    <div className="cs-security-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="cs-security" role="dialog" aria-modal="true" aria-labelledby="cs-security-title">
        <header>
          <h2 id="cs-security-title">App security</h2>
          <button type="button" ref={closeRef} onClick={onClose} aria-label="Close"><i className="bi bi-x-lg" aria-hidden="true" /></button>
        </header>
        {phone && !phone.supported && <p>Update the CodeSphere app to use app lock and fingerprint sign-in.</p>}
        {phone?.supported && (
          <>
            <Row
              icon="bi-phone"
              title="App lock"
              text={phone.screenLock || on
                ? 'Open CodeSphere with your fingerprint, face or phone PIN. Locks after a minute away.'
                : 'First set a screen lock in your phone’s settings.'}
              checked={on}
              disabled={busy || (!phone.screenLock && !on)}
              onChange={() => run(() => setLock(!on))}
            />
            <Row
              icon="bi-fingerprint"
              title="Fingerprint sign-in"
              text={phone.fingerprint || saved
                ? 'After signing out, sign back in with a fingerprint. Any fingerprint saved on this phone will work.'
                : 'First add a fingerprint in your phone’s settings.'}
              checked={saved}
              disabled={busy || (!phone.fingerprint && !saved)}
              onChange={toggleFingerprint}
            />
          </>
        )}
        {error && <p className="cs-security-error" role="alert">{error}</p>}
      </section>
    </div>,
    document.body,
  );
}
