// Fingerprint sign-in: after signing out, the member gets back in with a
// fingerprint instead of the password. The app keeps their 90-day sign-in token
// encrypted, and only a fingerprint scan opens it (PhoneSecurity.java). The
// password is never saved; changing it makes the saved sign-in useless.
import { CodeSphereNative } from './native';

// Whose sign-in is saved, to show on the sign-in page: { id, name }.
const WHO_KEY = 'codesphere_fingerprint';

export function savedMember() {
  try {
    return JSON.parse(localStorage.getItem(WHO_KEY) || 'null');
  } catch {
    return null;
  }
}

export async function turnOffFingerprint() {
  localStorage.removeItem(WHO_KEY);
  await CodeSphereNative.clearSignIn();
}

// Saves the sign-in, then reads it back with a scan, so it is on only if it works.
export async function turnOnFingerprint(member) {
  const token = localStorage.getItem('codesphere_token');
  try {
    await CodeSphereNative.saveSignIn({ token, newKey: true });
    await CodeSphereNative.readSignIn({ title: 'Turn on fingerprint sign-in' });
  } catch (error) {
    await turnOffFingerprint().catch(() => {});
    throw error;
  }
  localStorage.setItem(WHO_KEY, JSON.stringify(member));
}

// The sign-in was renewed: save the new token. Needs no scan.
export async function keepFingerprintFresh(memberId, token) {
  if (!token || savedMember()?.id !== memberId) return;
  await CodeSphereNative.saveSignIn({ token });
}

// signIn(token): AuthContext's loginWithToken.
export async function signInWithFingerprint(signIn) {
  try {
    const { token } = await CodeSphereNative.readSignIn({ title: 'Sign in to CodeSphere' });
    return await signIn(token);
  } catch (error) {
    // changed: the phone's fingerprints changed. 401: password changed, or 90 days passed.
    if (error?.code === 'changed' || error?.status === 401) {
      await turnOffFingerprint().catch(() => {});
      const gone = new Error('Sign in with your password this time. You can then turn fingerprint sign-in on again.');
      gone.gone = true;
      throw gone;
    }
    throw error;
  }
}
