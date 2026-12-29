import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

const PING_MS = 4 * 60 * 1000;
const send = (body) => apiRequest('/insights/visit', { method: 'POST', body: JSON.stringify(body) }).catch(() => {});

// Tells the server which section is being used, for the admin Analytics page.
// While a page stays open in front, a quiet ping keeps the person "online".
export default function VisitTracker() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const userId = user?.id || user?._id || '';

  useEffect(() => {
    send({ path: pathname });
  }, [pathname, userId]);

  useEffect(() => {
    const ping = () => document.visibilityState === 'visible' && send({ path: window.location.pathname, ping: true });
    const timer = setInterval(ping, PING_MS);
    document.addEventListener('visibilitychange', ping);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', ping);
    };
  }, []);

  return null;
}
