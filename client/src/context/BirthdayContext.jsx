/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { apiRequest } from '../lib/api';
import { isBirthday, todayInIndia } from '../lib/birthday';

const BirthdayContext = createContext({ birthday: null, update: () => {} });
export const useBirthday = () => useContext(BirthdayContext);

// Holds the member's own birthday for the day it lasts (India time), null on
// every other day. The server is asked only when the date matches, and decides:
// a birthday comes once a year even if the date is corrected.
export function BirthdayProvider({ children }) {
  const { user, token } = useAuth();
  const [today, setToday] = useState(todayInIndia);
  const [answer, setAnswer] = useState({ key: '', birthday: null });
  const key = token && user?.role === 'user' && isBirthday(user.dateOfBirth, today) ? `${user.id}-${today}` : '';

  // A tab left open past midnight starts and ends the party by itself.
  useEffect(() => {
    const check = () => setToday(todayInIndia());
    const timer = setInterval(check, 60 * 1000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    apiRequest('/birthday').then((r) => alive && setAnswer({ key, birthday: r.birthday })).catch(() => {});
    return () => { alive = false; };
  }, [key]);

  const birthday = key && answer.key === key ? answer.birthday : null;
  const update = useCallback((changes) => {
    setAnswer((current) => (current.birthday ? { ...current, birthday: { ...current.birthday, ...changes } } : current));
  }, []);
  const value = useMemo(() => ({ birthday, update }), [birthday, update]);
  return <BirthdayContext.Provider value={value}>{children}</BirthdayContext.Provider>;
}
