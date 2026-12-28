import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useBirthday } from '../context/BirthdayContext';
import { apiRequest } from '../lib/api';
import { celebrateBadges } from '../lib/badges';
import { firstNameOf } from '../lib/birthday';
import { throwConfetti } from '../lib/confetti';
import BirthdayCake from './BirthdayCake';
import BirthdayCard from './BirthdayCard';
import MemberLink from './MemberLink';
import ProfileAvatar from './ProfileAvatar';
import '../css/Birthday.css';

// Top of the Overview, on the member's own birthday.
export default function BirthdayPanel() {
  const { birthday } = useBirthday();
  return birthday ? <Panel birthday={birthday} /> : null;
}

function Panel({ birthday }) {
  const { user } = useAuth();
  const { refresh } = useBirthday();
  useEffect(() => { refresh(); }, [refresh]); // wishes that came since the page was opened
  const { extraXp, wishes } = birthday;

  return (
    <section className="bday-panel" aria-labelledby="bday-panel-title">
      <BirthdayCake />
      <div className="bday-panel-main">
        <h2 id="bday-panel-title">Happy birthday, {firstNameOf(user)}!</h2>
        <p>
          Triple XP in every section until midnight.
          {extraXp > 0 && <> Birthday bonus so far: <strong>+{extraXp.toLocaleString('en-IN')} XP</strong>.</>}
        </p>
        <GiftBox xp={birthday.giftXp} />
      </div>
      <div className="bday-more">
        <div className="bday-wishes">
          <h3>{wishes.length ? `${wishes.length} ${wishes.length === 1 ? 'wish' : 'wishes'} from the club` : 'Wishes from the club'}</h3>
          {wishes.length ? (
            <ul>
              {wishes.map((w) => (
                <li key={w.from.id}>
                  <ProfileAvatar user={w.from} className="bday-avatar" loading="lazy" />
                  <div><MemberLink user={w.from} /><p>{w.text}</p></div>
                </li>
              ))}
            </ul>
          ) : <p>When members send you a wish today, it shows up here.</p>}
        </div>
        <BirthdayCard />
      </div>
    </section>
  );
}

function GiftBox({ xp }) {
  const { update } = useBirthday();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const opened = xp !== null;

  const open = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await apiRequest('/birthday/gift', { method: 'POST' });
      update({ giftXp: r.giftXp });
      throwConfetti();
      celebrateBadges(r.newBadges);
    } catch (err) {
      setError(err.message || 'Could not open your gift. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`bday-gift${opened ? ' is-open' : ''}`}>
      <svg viewBox="0 0 96 96" width="84" height="84" aria-hidden="true" focusable="false">
        <path d="M14 44h68v40a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6z" fill="#F05A36" />
        <path d="M41 44h14v46H41z" fill="#FFD27A" />
        <g className="bday-lid">
          <path d="M48 28C34 6 18 14 26 24c4 5 14 5 22 4zM48 28C62 6 78 14 70 24c-4 5-14 5-22 4z" fill="none" stroke="#F2B33D" strokeWidth="6" strokeLinejoin="round" />
          <path d="M12 28h72a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V32a4 4 0 0 1 4-4z" fill="#D94324" />
          <path d="M40 28h16v18H40z" fill="#FFE3A8" />
        </g>
      </svg>
      <div role="status">
        <strong>{opened ? `+${xp} XP` : 'A gift box for you'}</strong>
        <span>{opened ? 'Your birthday gift, already added to your total.' : 'Surprise XP inside. It’s here until midnight.'}</span>
        {!opened && <button type="button" className="bday-button" onClick={open} disabled={busy}>{busy ? 'Opening…' : 'Open my gift'}</button>}
        {error && <span className="bday-error">{error}</span>}
      </div>
    </div>
  );
}
