import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiRequest } from '../lib/api';
import { birthDateProblem } from '../lib/memberDetails';
import { useNotice } from '../context/NoticeContext';
import BirthDateInput from './BirthDateInput';
import '../css/Badges.css';

// Admin: change a member's date of birth. Members can correct it only once.
export default function AdminBirthDate({ userId, userName, initial = '' }) {
  const { showNotice } = useNotice();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const start = () => { setValue(saved); setError(''); setOpen(true); };
  const save = async () => {
    const problem = birthDateProblem(value);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const r = await apiRequest(`/users/admin/${userId}/date-of-birth`, { method: 'PUT', body: JSON.stringify({ dateOfBirth: value }) });
      setSaved(r.dateOfBirth);
      setOpen(false);
      showNotice({ tone: 'success', kicker: 'Date of birth', title: 'Date of birth changed', message: `${userName}’s date of birth is saved.` });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button type="button" className="adm-badges-toggle" onClick={start} aria-haspopup="dialog">
        <i className="bi bi-cake2" aria-hidden="true" /> Date of birth
      </button>
      {open && createPortal(
        <div className="adm-modal-backdrop" onClick={() => setOpen(false)} role="presentation">
          <div className="adm-modal-card" role="dialog" aria-modal="true" aria-labelledby="adm-birth-title" onClick={(e) => e.stopPropagation()}>
            <div className="adm-modal-header">
              <div className="adm-modal-header-text"><h3 id="adm-birth-title">Date of birth</h3></div>
              <button type="button" className="adm-modal-close" onClick={() => setOpen(false)} aria-label="Close"><i className="bi bi-x-lg" aria-hidden="true" /></button>
            </div>
            <div className="adm-modal-body adm-birth">
              <p id="adm-birth-label">Change {userName}’s date of birth. Triple XP is still given at most once a year.</p>
              <BirthDateInput id="adm-birth" value={value} onChange={setValue} disabled={saving} />
              {error && <p role="alert" style={{ color: '#b3261e', margin: '12px 0 0' }}>{error}</p>}
            </div>
            <div className="adm-modal-footer">
              <span className="adm-modal-footer-hint" />
              <button type="button" className="adm-modal-done-btn" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
