import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { useNotice } from '../context/NoticeContext';
import '../css/Birthday.css';

// Profile, under the date of birth: whether the club sees their birthday.
export default function BirthdayVisibility() {
  const { showNotice } = useNotice();
  const [shown, setShown] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    apiRequest('/newsletter/me').then((r) => alive && setShown(r.birthdayShown)).catch(() => {});
    return () => { alive = false; };
  }, []);

  const toggle = async () => {
    const next = !shown;
    setShown(next);
    setSaving(true);
    try {
      await apiRequest('/newsletter/me', { method: 'PUT', body: JSON.stringify({ birthdayShown: next }) });
    } catch (error) {
      setShown(!next);
      showNotice({ tone: 'error', kicker: 'Birthday', title: 'Couldn’t save that', message: error.message || 'Try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <label className="email-preference-row bday-shown">
      <span className="email-preference-icon" aria-hidden="true"><i className="bi bi-cake2" /></span>
      <span className="email-preference-copy">
        <strong>Show my birthday to the club</strong>
        <small>Members see the day and month on your profile and can wish you, but never the year or your age. Turn this off and nobody sees it; your gifts and triple XP stay.</small>
      </span>
      <span className="email-preference-switch">
        <input type="checkbox" checked={Boolean(shown)} onChange={toggle} disabled={shown === null || saving} />
        <span aria-hidden="true" />
      </span>
    </label>
  );
}
