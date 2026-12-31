import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';

import { AUTH_EXPIRED_EVENT, apiRequest } from '../lib/api';
import SessionExpiredModal from '../components/SessionExpiredModal';
import { isApp } from '../lib/platform';
import { forgetBrowser, refreshSubscription } from '../lib/webPush';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('codesphere_user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      localStorage.removeItem('codesphere_user');
      return null;
    }
  });

  const [token, setToken] = useState(
    () => localStorage.getItem('codesphere_token')
  );

  const navigate = useNavigate();
  const [sessionNotice, setSessionNotice] = useState(null);

  const logout = useCallback(() => {
    // Android app: stop push notifications to this phone for this member.
    if (isApp()) {
      const previous = localStorage.getItem('codesphere_token');
      import('../mobile/push').then((m) => m.forgetDevice(previous)).catch(() => {});
    } else {
      forgetBrowser(localStorage.getItem('codesphere_token'));
    }
    localStorage.removeItem('codesphere_token');
    localStorage.removeItem('codesphere_user');

    setToken(null);
    setUser(null);
    setSessionNotice(null);
  }, []);

  // A newer sign-in token for the same member.
  const replaceToken = useCallback((next) => {
    localStorage.setItem('codesphere_token', next);
    setToken(next);
  }, []);

  const closeSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const goToSignIn = useCallback(() => {
    setSessionNotice(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  useEffect(() => {
    const handleExpired = (event) => {
      const currentToken = localStorage.getItem('codesphere_token');
      const failedToken = event.detail?.token;

      if (!currentToken || (failedToken && failedToken !== currentToken)) return;

      logout();
      setSessionNotice({
        message: 'Your sign-in is no longer valid. Please sign in again to continue.',
      });
    };

    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
  }, [logout]);

  // Refresh the saved user from the server on load and after sign-in, so
  // changes (staff roles, photo, username, profile details) show up without
  // signing in again. /auth/me has account data; /users/profile adds the
  // developer profile. Both are merged into the saved user.
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    const merge = (data) => {
      if (cancelled || !data?.user) return;
      if (data.token) replaceToken(data.token); // app sign-in renewed
      setUser((current) => {
        if (!current) return current;
        const next = { ...current, ...data.user };
        localStorage.setItem('codesphere_user', JSON.stringify(next));
        return next;
      });
    };
    apiRequest('/auth/me').then(merge).catch(() => {});
    apiRequest('/users/profile').then(merge).catch((error) => {
      console.error('Failed to refresh user profile:', error.message);
    });
    return () => {
      cancelled = true;
    };
  }, [token, replaceToken]);

  // Notifications already allowed on this device: send them to this member.
  useEffect(() => {
    if (token) refreshSubscription();
  }, [token]);

  async function sendOtp(email) {
    return apiRequest('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async function verifyOtp(email, otp) {
    return apiRequest('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    });
  }

  async function forgotPassword(email) {
    return apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async function verifyResetOtp(email, otp) {
    return apiRequest('/auth/verify-reset-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    });
  }

  async function resetPassword(email, password) {
    return apiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  async function login(email, password) {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, app: isApp() }),
    });

    localStorage.setItem('codesphere_token', data.token);
    localStorage.setItem('codesphere_user', JSON.stringify(data.user));

    setToken(data.token);
    setUser(data.user);
    setSessionNotice(null);

    return data.user;
  }

  // Android app: sign in with a token saved behind the phone's fingerprint.
  async function loginWithToken(savedToken) {
    const data = await apiRequest('/auth/me', {
      headers: { Authorization: `Bearer ${savedToken}` },
    });
    const next = data.token || savedToken; // renewed if it was a day old

    localStorage.setItem('codesphere_token', next);
    localStorage.setItem('codesphere_user', JSON.stringify(data.user));

    setToken(next);
    setUser(data.user);
    setSessionNotice(null);

    return data.user;
  }

  async function register(
    name,
    email,
    password,
    collegeName,
    yearOfStudy,
    graduationYear,
    department,
    dateOfBirth,
    about
  ) {
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name,
        email,
        password,
        collegeName,
        yearOfStudy,
        graduationYear,
        department,
        dateOfBirth,
        about, // past members only: how they were part of the club
        app: isApp(),
      }),
    });

    localStorage.setItem('codesphere_token', data.token);
    localStorage.setItem('codesphere_user', JSON.stringify(data.user));

    setToken(data.token);
    setUser(data.user);
    setSessionNotice(null);

    return data.user;
  }

  // Merge fields into the signed-in user (and the saved copy).
  function updateUser(patch) {
    setUser((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      localStorage.setItem('codesphere_user', JSON.stringify(next));
      return next;
    });
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        login,
        loginWithToken,
        register,
        sendOtp,
        verifyOtp,
        forgotPassword,
        verifyResetOtp,
        resetPassword,
        updateUser,
        replaceToken,
        logout,
      }}
    >
      {children}
      <SessionExpiredModal
        open={Boolean(sessionNotice)}
        message={sessionNotice?.message}
        onClose={closeSessionNotice}
        onSignIn={goToSignIn}
      />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.');
  }

  return context;
}