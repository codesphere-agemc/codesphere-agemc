import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { returnPath } from '../lib/returnTo';
import { useAuth } from '../context/AuthContext';
import { useNotice } from '../context/NoticeContext';
import '../css/Register.css';
import { useSeo } from '../lib/seo';
import SnowLedge from '../components/SnowLedge';
import BirthDateInput from '../components/BirthDateInput';
import { DEPARTMENTS, birthDateProblem } from '../lib/memberDetails';

const DEFAULT_COLLEGE = 'ALIPURDUAR GOVERNMENT ENGINEERING AND MANAGEMENT COLLEGE';

const STUDY_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
];

const GRADUATION_YEARS = Array.from(
  { length: 9 },
  (_, index) => String(new Date().getFullYear() + index)
);

// "I've graduated": past members give the year they left instead, and an admin confirms them.
const GRADUATED = 'Graduated';
const PAST_YEARS = Array.from({ length: 40 }, (_, index) => String(new Date().getFullYear() - index));

export default function Register() {
  useSeo({ title: 'Join CodeSphere', description: 'Create your free CodeSphere account to join events, hackathons, coding challenges, aptitude practice and projects.', path: '/register' });
  const { user, sendOtp, verifyOtp, register } = useAuth();
  const { showNotice } = useNotice();
  const navigate = useNavigate();
  const location = useLocation();

  const [step, setStep] = useState(1);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [name, setName] = useState('');
  const [collegeName, setCollegeName] = useState(DEFAULT_COLLEGE);
  const [yearOfStudy, setYearOfStudy] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [about, setAbout] = useState('');
  const graduated = yearOfStudy === GRADUATED;
  const afterJoining = graduated ? '/alumni' : '/user';
  const [department, setDepartment] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);

  if (user) {
    return (
      <Navigate
        to={returnPath(location.state?.from) || (user.role === 'admin' ? '/admin' : afterJoining)}
        replace
      />
    );
  }

  async function handleSendOtp(event) {
    event.preventDefault();

    if (!name.trim() || !collegeName.trim() || !yearOfStudy || !graduationYear || !department) {
      showNotice({
        tone: 'error',
        kicker: 'Missing details',
        title: 'Complete your details',
        message: 'Please fill in your name, college, department, year of study and graduation year.',
      });
      return;
    }

    if (graduated && about.trim().length < 10) {
      showNotice({ tone: 'error', kicker: 'Missing details', title: 'How were you part of the club?', message: 'Write your role, the years you were active, or a member who knows you.' });
      return;
    }

    const dateProblem = birthDateProblem(dateOfBirth);
    if (dateProblem) {
      showNotice({ tone: 'error', kicker: 'Date of birth', title: 'Check your date of birth', message: dateProblem });
      return;
    }

    setLoading(true);

    try {
      const result = await sendOtp(email.trim());
      setStep(2);
      showNotice({
        tone: 'success',
        kicker: 'Verification code sent',
        title: 'Check your email',
        message: result.message || 'Verification code sent to your email.',
      });
    } catch (err) {
      showNotice({
        tone: 'error',
        kicker: 'Verification code',
        title: "Couldn't send the code",
        message: err.message || 'Unable to send verification code.',
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(event) {
    event.preventDefault();

    if (!/^\d{6}$/.test(otp)) {
      showNotice({
        tone: 'error',
        kicker: 'Verification code',
        title: 'Enter a six-digit code',
        message: 'The verification code must be exactly six digits.',
      });
      return;
    }

    setLoading(true);

    try {
      const result = await verifyOtp(email.trim(), otp.trim());
      setStep(3);
      showNotice({
        tone: 'success',
        kicker: 'Email verified',
        title: 'You can set your password',
        message: result.message || 'Email verified successfully.',
      });
    } catch (err) {
      showNotice({
        tone: 'error',
        kicker: 'Email verification',
        title: "Couldn't verify your email",
        message: err.message || 'Unable to verify your email.',
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    setLoading(true);

    try {
      const result = await sendOtp(email.trim());
      setOtp('');
      showNotice({
        tone: 'success',
        kicker: 'Verification code resent',
        title: 'Check your email again',
        message: result.message || 'A new verification code has been sent.',
      });
    } catch (err) {
      showNotice({
        tone: 'error',
        kicker: 'Verification code',
        title: "Couldn't resend the code",
        message: err.message || 'Unable to resend verification code.',
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(event) {
    event.preventDefault();

    if (password.length < 8 || password.length > 128) {
      showNotice({
        tone: 'error',
        kicker: 'Password',
        title: 'Choose a longer password',
        message: 'Password must contain 8–128 characters.',
      });
      return;
    }

    if (password !== confirmPassword) {
      showNotice({
        tone: 'error',
        kicker: 'Password',
        title: 'Passwords do not match',
        message: 'Re-enter your password in both fields to confirm it.',
      });
      return;
    }

    setLoading(true);

    try {
      await register(
        name.trim(),
        email.trim(),
        password,
        collegeName.trim(),
        yearOfStudy,
        graduationYear,
        department,
        dateOfBirth,
        graduated ? about.trim() : undefined
      );

      // Back to the page they were on (e.g. an event), else the dashboard.
      navigate(returnPath(location.state?.from) || afterJoining, { replace: true });
    } catch (err) {
      showNotice({
        tone: 'error',
        kicker: 'Create account',
        title: "Couldn't create your account",
        message: err.message || 'Unable to create your account.',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <form
        className="auth-card"
        onSubmit={
          step === 1
            ? handleSendOtp
            : step === 2
              ? handleVerifyOtp
              : handleRegister
        }
      >
        <SnowLedge />
        <Link to="/" className="auth-brand">
          Code<span>Sphere</span>
        </Link>

        <p className="auth-eyebrow">JOIN THE COMMUNITY</p>
        <h1>Create your account</h1>

        <p className="auth-subtitle">
          {step === 1 && 'Enter your details to get started.'}
          {step === 2 && 'Verify your email address to continue.'}
          {step === 3 && 'Your email is verified. Set your password.'}
        </p>

        {/* Modern three-step progress indicator */}
        <div className="auth-steps">
          {[
            { number: 1, label: 'Details' },
            { number: 2, label: 'Verify Email' },
            { number: 3, label: 'Password' },
          ].map((item) => (
            <div
              className={`auth-step ${step === item.number
                ? 'active'
                : step > item.number
                  ? 'completed'
                  : ''
                }`}
              key={item.number}
            >
              <div className="auth-step-circle">
                {step > item.number ? '✓' : item.number}
              </div>
              <span>{item.label}</span>
            </div>
          ))}
        </div>

        {/* STEP 1: Personal details */}
        {step === 1 && (
          <>
            <label htmlFor="register-name">Full name</label>
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your full name"
              required
            />

            <label htmlFor="register-college">College name</label>
            <input
              id="register-college"
              type="text"
              maxLength={150}
              value={collegeName}
              onChange={(event) => setCollegeName(event.target.value)}
              placeholder="Your college name"
              required
            />

            <label htmlFor="register-department">Department</label>
            <select
              id="register-department"
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
              required
            >
              <option value="">Select your department</option>
              {DEPARTMENTS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>

            <label htmlFor="register-birth" id="register-birth-label">Date of birth</label>
            <BirthDateInput id="register-birth" value={dateOfBirth} onChange={setDateOfBirth} />

            <label htmlFor="register-year">Year of study</label>
            <select
              id="register-year"
              value={yearOfStudy}
              onChange={(event) => {
                setYearOfStudy(event.target.value);
                if ((event.target.value === GRADUATED) !== graduated) setGraduationYear('');
              }}
              required
            >
              <option value="">Select current study year</option>
              {STUDY_YEARS.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
              <option value={GRADUATED}>I’ve graduated</option>
            </select>

            <label htmlFor="register-graduation-year">{graduated ? 'The year you graduated' : 'Expected graduation year'}</label>
            <select
              id="register-graduation-year"
              value={graduationYear}
              onChange={(event) => setGraduationYear(event.target.value)}
              required
            >
              <option value="">{graduated ? 'Select the year' : 'Select expected graduation year'}</option>
              {(graduated ? PAST_YEARS : GRADUATION_YEARS).map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>

            {graduated && (
              <>
                <label htmlFor="register-about">How were you part of the club?</label>
                <textarea
                  id="register-about"
                  rows={3}
                  maxLength={300}
                  value={about}
                  onChange={(event) => setAbout(event.target.value)}
                  placeholder="Your role, the years you were active, or a member who knows you"
                  aria-describedby="register-about-hint"
                  required
                />
                <small id="register-about-hint">An admin checks this before you appear on the alumni page. You can use the site straight away.</small>
              </>
            )}

            <label htmlFor="register-email">Email address (college email preferred)</label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
            />

            <button
              className="auth-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? 'Sending code...' : 'Send verification code'}
            </button>
          </>
        )}

        {/* STEP 2: Email verification */}
        {step === 2 && (
          <>
            <p className="auth-subtitle">
              Verification code sent to <strong>{email}</strong>
            </p>

            <label htmlFor="register-otp">
              Six-digit verification code
            </label>
            <input
              id="register-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              value={otp}
              onChange={(event) =>
                setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="Enter your OTP"
              required
            />

            <button
              className="auth-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? 'Verifying...' : 'Verify email'}
            </button>

            <button
              className="auth-home"
              type="button"
              onClick={handleResendOtp}
              disabled={loading}
            >
              Resend verification code
            </button>

            <button
              className="auth-home"
              type="button"
              onClick={() => {
                setStep(1);
                setOtp('');
              }}
              disabled={loading}
            >
              Change email or details
            </button>
          </>
        )}

        {/* STEP 3: Create password */}
        {step === 3 && (
          <>
            <p className="auth-success">
              <i className="bi bi-check-circle" /> Email verified
            </p>

            <label htmlFor="register-password">Password</label>
            <div className="password-input-wrap">
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
              </button>
            </div>

            <label htmlFor="confirm-password">Confirm password</label>
            <div className="password-input-wrap">
              <input
                id="confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Enter your password again"
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword
                    ? 'Hide confirm password'
                    : 'Show confirm password'
                }
                aria-pressed={showConfirmPassword}
              >
                <i
                  className={`bi ${showConfirmPassword ? 'bi-eye-slash' : 'bi-eye'
                    }`}
                />
              </button>
            </div>

            <button
              className="auth-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </>
        )}

        <p className="auth-switch">
          Already registered? <Link to="/login">Sign in</Link>
        </p>

        <Link to="/" className="auth-home">
          <i className="bi bi-arrow-left" /> Back to website
        </Link>
      </form>
    </main>
  );
}