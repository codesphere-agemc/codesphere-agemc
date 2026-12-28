import { useAuth } from '../context/AuthContext';
import { useBirthday } from '../context/BirthdayContext';
import { firstNameOf } from '../lib/birthday';
import BirthdayCake from './BirthdayCake';
import '../css/Birthday.css';

// Top of the Overview, on the member's own birthday.
export default function BirthdayPanel() {
  const { user } = useAuth();
  const { birthday } = useBirthday();
  if (!birthday) return null;
  return (
    <section className="bday-panel" aria-labelledby="bday-panel-title">
      <BirthdayCake />
      <div className="bday-panel-main">
        <h2 id="bday-panel-title">Happy birthday, {firstNameOf(user)}!</h2>
        <p>
          Triple XP in every section until midnight.
          {birthday.extraXp > 0 && <> Birthday bonus so far: <strong>+{birthday.extraXp.toLocaleString('en-IN')} XP</strong>.</>}
        </p>
      </div>
    </section>
  );
}
