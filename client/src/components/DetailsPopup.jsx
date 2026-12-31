import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { DEPARTMENTS, birthDateProblem } from '../lib/memberDetails';
import BirthDateInput from './BirthDateInput';
import '../css/MemberDetails.css';

// Pages where it waits: a timed test, the queue at an event's door, and the New Year show.
const BUSY_PAGE = /^\/((aptitude\/exam|check-in)\/|2027\/?$)/;

// Asks members who joined before department and date of birth were required.
// It can't be closed: they fill it in or sign out.
export default function DetailsPopup() {
  const { user, token } = useAuth();
  const { pathname } = useLocation();
  if (!token || user?.role !== 'user' || !user.needsDetails || BUSY_PAGE.test(pathname)) return null;
  return createPortal(<Dialog key={user.id} />, document.body);
}

function Dialog() {
  const { user, updateUser, logout } = useAuth();
  const card = useRef(null);
  const [department, setDepartment] = useState(user.department || '');
  const [birthDate, setBirthDate] = useState(/^\d{4}-\d{2}-\d{2}$/.test(user.dateOfBirth) ? user.dateOfBirth : '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // A department from the old list stays as it is.
  const oldDepartment = Boolean(user.department) && !DEPARTMENTS.includes(user.department);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    card.current?.querySelector('select')?.focus();
    // Keyboard focus stays inside.
    const onKey = (e) => {
      if (e.key !== 'Tab' || !card.current) return;
      const items = card.current.querySelectorAll('select:not([disabled]), button:not([disabled])');
      const [first, last] = [items[0], items[items.length - 1]];
      const inside = card.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const save = async (e) => {
    e.preventDefault();
    const problem = department ? birthDateProblem(birthDate) : 'Choose your department.';
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const r = await apiRequest('/users/profile', { method: 'PATCH', body: JSON.stringify({ department, dateOfBirth: birthDate }) });
      updateUser({ department: r.user.department, dateOfBirth: r.user.dateOfBirth, needsDetails: r.needsDetails });
    } catch (err) {
      setError(err.message || 'Couldn’t save. Try again.');
      setSaving(false);
    }
  };

  return (
    <div className="mdet-backdrop">
      <form ref={card} className="mdet-card" role="dialog" aria-modal="true" aria-labelledby="mdet-title" aria-describedby="mdet-lead" onSubmit={save} data-snowless>
        <h2 id="mdet-title">Two details to finish your profile</h2>
        <p id="mdet-lead">Every member needs a department and a date of birth. On your birthday we’ll have something for you.</p>

        <label htmlFor="mdet-department">Department</label>
        <select id="mdet-department" value={department} onChange={(e) => setDepartment(e.target.value)} disabled={saving || oldDepartment} required>
          <option value="">Choose your department</option>
          {(oldDepartment ? [user.department] : DEPARTMENTS).map((name) => <option key={name} value={name}>{name}</option>)}
        </select>

        <span className="mdet-label" id="mdet-birth-label">Date of birth</span>
        <BirthDateInput id="mdet-birth" value={birthDate} onChange={setBirthDate} disabled={saving} />
        <p className="mdet-hint">Members see the day and month so they can wish you, never the year. You can hide it in your profile. Check it before saving: you can correct it once.</p>

        {error && <p className="mdet-error" role="alert">{error}</p>}
        <button type="submit" className="mdet-save" disabled={saving}>{saving ? 'Saving…' : 'Save details'}</button>
        <button type="button" className="mdet-out" onClick={logout} disabled={saving}>Sign out</button>
      </form>
    </div>
  );
}
