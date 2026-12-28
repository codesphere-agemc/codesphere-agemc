import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { dayAndMonth } from '../lib/birthday';
import MemberLink from './MemberLink';
import ProfileAvatar from './ProfileAvatar';
import '../css/Birthday.css';

// Whose birthday it is, with a ready-made wish to send, and whose is in the next
// week. Nothing when there are none.
export default function BirthdaysToday() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [picking, setPicking] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isMember = user?.role === 'user';

  useEffect(() => {
    if (!isMember) return undefined;
    let alive = true;
    apiRequest('/birthday/today').then((r) => alive && setData(r)).catch(() => {});
    return () => { alive = false; };
  }, [isMember]);

  const coming = data?.coming || [];
  if (!data?.members?.length && !coming.length) return null;

  const send = async (member, wish) => {
    setBusy(true);
    setError('');
    try {
      const { sent } = await apiRequest(`/birthday/wish/${member.id}`, { method: 'POST', body: JSON.stringify({ wish }) });
      setData((d) => ({ ...d, members: d.members.map((m) => (m.id === member.id ? { ...m, sent } : m)) }));
      setPicking('');
    } catch (err) {
      setError(err.message || 'Could not send your wish. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bday-today" aria-label="Birthdays">
      {data.members.length > 0 && <h2>{data.members.length === 1 ? 'Birthday today' : 'Birthdays today'}</h2>}
      {data.members.length > 0 && <ul>
        {data.members.map((member) => {
          const open = picking === member.id && !member.sent;
          return (
            <li key={member.id}>
              <div className="bday-person">
                <ProfileAvatar user={member} className="bday-avatar" loading="lazy" />
                <div>
                  <MemberLink user={member} />
                  {member.sent && <p>You sent: {member.sent}</p>}
                </div>
                {!member.sent && (
                  <button type="button" className="bday-button is-plain" aria-expanded={open} aria-label={`Send ${member.name} a wish`} onClick={() => { setError(''); setPicking(open ? '' : member.id); }}>
                    {open ? 'Close' : 'Send a wish'}
                  </button>
                )}
              </div>
              {open && (
                <div className="bday-choices" role="group" aria-label={`Wishes for ${member.name}`}>
                  {data.choices.map((c) => <button key={c.id} type="button" disabled={busy} onClick={() => send(member, c.id)}>{c.text}</button>)}
                  {error && <span className="bday-error" role="alert">{error}</span>}
                </div>
              )}
            </li>
          );
        })}
      </ul>}
      {coming.length > 0 && <h2>{coming.length === 1 ? 'Birthday coming up' : 'Birthdays coming up'}</h2>}
      {coming.length > 0 && (
        <ul>
          {coming.map((member) => (
            <li key={member.id}>
              <div className="bday-person">
                <ProfileAvatar user={member} className="bday-avatar" loading="lazy" />
                <div>
                  <MemberLink user={member} />
                  <p>{dayAndMonth(member.day)}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
