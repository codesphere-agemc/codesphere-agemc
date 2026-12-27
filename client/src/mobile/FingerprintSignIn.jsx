import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { reason } from './appLock';
import { savedMember, signInWithFingerprint } from './fingerprint';
import { nativeInfo } from './native';
import './mobile.css';

// On the sign-in page, for a member who turned fingerprint sign-in on. The page
// itself moves on once they are signed in.
export default function FingerprintSignIn() {
  const { loginWithToken } = useAuth();
  const [member, setMember] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    nativeInfo().then(({ security }) => { if (alive && security) setMember(savedMember()); });
    return () => { alive = false; };
  }, []);

  const signIn = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithFingerprint(loginWithToken);
    } catch (problem) {
      if (problem.gone) setMember(null);
      setError(problem.code === 'unavailable' ? problem.message : reason(problem));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {member && (
        <button type="button" className="cs-fingerprint" onClick={signIn} disabled={busy}>
          <i className="bi bi-fingerprint" aria-hidden="true" />
          {busy ? 'Signing in…' : `Sign in as ${member.name || 'yourself'} with fingerprint`}
        </button>
      )}
      {error && <p className="cs-security-error" role="alert">{error}</p>}
    </>
  );
}
