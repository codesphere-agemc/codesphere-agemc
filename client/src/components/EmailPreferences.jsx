import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { useNotice } from '../context/NoticeContext';

const PREFERENCES = [
  {
    key: 'practice',
    icon: 'bi-calendar-check',
    label: 'Daily practice',
    description: 'Today’s aptitude challenge, bug, your active project and a coding problem. Every morning while you’re active, every third morning if you’ve been away for a week.',
  },
  {
    key: 'updates',
    icon: 'bi-megaphone',
    label: 'Community updates',
    description: 'Announcements, events, hackathons, projects, and study guides.',
  },
  {
    key: 'race',
    icon: 'bi-trophy',
    label: 'Half-year race & rewards',
    description: 'Race announcements, prize news and when the winners are revealed.',
  },
  {
    key: 'birthday',
    icon: 'bi-cake2',
    label: 'Birthday wishes',
    description: 'One email a year, on your birthday.',
  },
  {
    key: 'subscribed',
    icon: 'bi-newspaper',
    label: 'Weekly Tech Brief',
    description: 'The most useful developer stories, delivered once a week. Off by default.',
  },
  {
    key: 'daily',
    icon: 'bi-lightning-charge',
    label: 'Daily Today in Tech',
    description: 'A short digest of what matters in tech every morning. Off by default.',
  },
];

export default function EmailPreferences({ email = '', open = false, onToggle }) {
  const { showNotice } = useNotice();
  const [prefs, setPrefs] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    apiRequest('/newsletter/me')
      .then((result) => !cancelled && setPrefs(result))
      .catch((loadError) => !cancelled && setError(loadError.message || 'Could not load email preferences.'));
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = async (key) => {
    if (!prefs || saving) return;
    const previous = prefs;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setSaving(true);
    try {
      const result = await apiRequest('/newsletter/me', {
        method: 'PUT',
        body: JSON.stringify({ [key]: next[key] }),
      });
      setPrefs(result);
      showNotice({
        tone: 'success',
        kicker: 'Email preferences',
        title: 'Preferences saved',
        message: 'Your email preferences have been updated.',
      });
    } catch (saveError) {
      setPrefs(previous);
      showNotice({
        tone: 'error',
        kicker: 'Email preferences',
        title: "Couldn't save your preferences",
        message: saveError.message || 'Could not save email preferences.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={`profile-section-card email-preferences-card ${open ? 'is-expanded' : ''}`}>
      <button
        type="button"
        className="profile-section-heading profile-section-toggle"
        onClick={onToggle}
        aria-expanded={open}
      >
        <span className="profile-section-toggle-copy">
          <span className="profile-section-toggle-title">Email preferences</span>
          <span className="profile-section-toggle-sub">
            Choose which optional emails you want to receive.
          </span>
        </span>
        <span className="profile-section-toggle-actions">
          <span className="profile-section-icon">
            <i className="bi bi-envelope-at" />
          </span>
          <i
            className={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`}
            aria-hidden="true"
          />
        </span>
      </button>

      {open && (
        <>
          {email && (
            <div className="email-preferences-address">
              <span>Emails are sent to</span>
              <strong>{email}</strong>
            </div>
          )}

          <div className="email-preferences-list">
            {PREFERENCES.map((preference) => (
              <label className="email-preference-row" key={preference.key}>
                <span className="email-preference-icon" aria-hidden="true">
                  <i className={`bi ${preference.icon}`} />
                </span>
                <span className="email-preference-copy">
                  <strong>{preference.label}</strong>
                  <small>{preference.description}</small>
                </span>
                <span className="email-preference-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(prefs?.[preference.key])}
                    onChange={() => toggle(preference.key)}
                    disabled={!prefs || saving}
                  />
                  <span aria-hidden="true" />
                </span>
              </label>
            ))}
          </div>

          {error && <p className="email-preferences-feedback is-error" role="alert">{error}</p>}

          <div className="email-preferences-note">
            <i className="bi bi-shield-lock" aria-hidden="true" />
            <span>Registration verification and password reset emails are always sent.</span>
          </div>
        </>
      )}
    </section>
  );
}
