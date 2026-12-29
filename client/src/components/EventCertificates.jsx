import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { certificatePath } from '../lib/certificateLink';
import { shortDay } from '../lib/eventDay';
import '../css/EventCertificates.css';

// The events a member has certificates for: on their profile (username) or,
// without a username, my own. Shows nothing when there are none.
export default function EventCertificates({ username = '', wrap = (list) => list }) {
  const [certificates, setCertificates] = useState([]);

  useEffect(() => {
    let gone = false;
    apiRequest(username ? `/events/certificates/member/${encodeURIComponent(username)}` : '/events/my-certificates')
      .then((r) => { if (!gone) setCertificates(r.certificates || []); })
      .catch(() => {});
    return () => { gone = true; };
  }, [username]);

  if (!certificates.length) return null;
  return wrap(
    <ul className="evc-list">
      {certificates.map((c) => (
        <li key={c.code}>
          <Link to={certificatePath(c.code)}>
            <strong>{c.title}</strong>
            <span>{c.award ? `${c.award}, ` : ''}{shortDay(c.date)}</span>
          </Link>
        </li>
      ))}
    </ul>,
  );
}
