import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { STATUS, quotaLevel } from '../lib/insights';
import '../css/AdminAnalytics.css';

// "Right now" on the admin home page; each card opens the Analytics page.
export default function AdminInsightCards() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiRequest('/insights/summary').then((r) => !cancelled && setData(r)).catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return null; // The rest of the dashboard still works.
  const online = data ? data.online.members + data.online.visitors : 0;
  const status = data && STATUS[data.status.level];

  return (
    <div className="aa-home" aria-busy={!data}>
      <Link to="/admin/analytics#members" className="aa-tile">
        <p>Active members today</p>
        <strong>{data ? data.activeToday : '…'}</strong>
        <small>{data ? `${online} online now` : 'Loading'}</small>
      </Link>
      <Link to="/admin/analytics#emails" className="aa-tile">
        <p>Emails left today</p>
        <strong>{data ? data.quota.left : '…'}</strong>
        <small className={data ? `aa-level ${quotaLevel(data.quota)}` : ''}>
          {data ? `${data.quota.bulkLeft} for announcements` : 'Loading'}
        </small>
      </Link>
      <Link to="/admin/analytics#server" className="aa-tile">
        <p>Server</p>
        <strong>{status ? status.label : '…'}</strong>
        <small className={data ? `aa-level ${data.status.level}` : ''}>
          {status ? <><i className={`bi ${status.icon}`} aria-hidden="true" /> {data.status.reasons[0] || 'No problems found'}</> : 'Loading'}
        </small>
      </Link>
    </div>
  );
}
