import React, { lazy, Suspense, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { returnPath } from '../lib/returnTo';
import { useNotice } from '../context/NoticeContext';
import { useSeo } from '../lib/seo';
import SnowLedge from '../components/SnowLedge';
import { isApp } from '../lib/platform';
import '../css/Register.css';

// Android app only; never loaded on the website.
const FingerprintSignIn = isApp() ? lazy(() => import('../mobile/FingerprintSignIn')) : null;

export default function Login() {
  useSeo({ title: 'Sign In', path: '/login', noindex: true });
  const { user, login } = useAuth();
  const { showNotice } = useNotice();
  const navigate = useNavigate();
  const location = useLocation();
  // The page a guest tried to open before being asked to sign in.
  const from = location.state?.from;
  // Back to the page they were on (e.g. the event they wanted to register
  // for); otherwise their dashboard.
  const returnTo = (signedIn) => returnPath(from) || (signedIn.role === 'admin' ? '/admin' : '/user');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  if (user) {
    return (
      <Navigate
        to={returnTo(user)}
        replace
      />
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);

    try {
      const loggedInUser = await login(email, password);

      navigate(returnTo(loggedInUser), { replace: true });
    } catch (err) {
      showNotice({
        tone: 'error',
        kicker: 'Sign in',
        title: "Couldn't sign you in",
        message: err.message || 'Unable to sign in. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <SnowLedge />
        <Link to="/" className="auth-brand">
          Code<span>Sphere</span>
        </Link>

        <p className="auth-eyebrow">WELCOME BACK</p>
        <h1>Sign in to CodeSphere</h1>

        <p className="auth-subtitle">
          {from ? 'Sign in or create an account to explore the rest of CodeSphere.' : 'Continue your journey with the community.'}
        </p>

        <label htmlFor="login-email">Email address</label>
        <input
          id="login-email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Enter your registered email"
          required
        />

        <label htmlFor="login-password">Password</label>

        <div className="password-input-wrap">
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            required
          />

          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
          >
            <i
              className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="login-forgot">
          <Link to="/reset-password">Forgot password?</Link>
        </div>

        <button
          className="auth-submit"
          type="submit"
          disabled={loading}
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>

        {FingerprintSignIn && (
          <Suspense fallback={null}>
            <FingerprintSignIn />
          </Suspense>
        )}

        <p className="auth-switch">
          New to CodeSphere? <Link to="/register" state={from ? { from } : undefined}>Create an account</Link>
        </p>

        <Link to="/" className="auth-home">
          <i className="bi bi-arrow-left" /> Back to website
        </Link>
      </form>
    </main>
  );
}