import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AdminCertificates from '../components/AdminCertificates';
import AdminEventFeedback from '../components/AdminEventFeedback';
import Navbar from '../components/Navbar';
import { apiRequest } from '../lib/api';
import { eventDay } from '../lib/eventDay';
import '../css/SiteVersions.css';
import '../css/AdminEventAfter.css';

// /admin/events/:id: what is left to do once an event is over.
export default function AdminEventAfter() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => apiRequest(`/events/admin/${id}/certificates`).then((r) => { setData(r); setError(''); }).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <Navbar />
      <main className="sv-page">
        <div className="container sv-body aea">
          <header className="sv-head">
            <h1>{data?.event.title || 'After the event'}</h1>
            <p className="sv-muted">
              {data && `${eventDay(data.event.date)}. ${data.attended} ${data.attended === 1 ? 'person' : 'people'} marked present. `}
              <Link to="/admin" state={{ activeSection: 'attendance' }}>Back to attendance</Link>
            </p>
          </header>
          {error && <p className="sv-msg is-error" role="alert">{error}</p>}
          {!data && !error && <p className="sv-muted">Loading…</p>}
          {data && <AdminCertificates base={`/events/admin/${id}`} changeAt="/events/admin/certificates" data={data} onChange={setData} />}
          {data && <AdminEventFeedback eventId={id} />}
        </div>
      </main>
    </>
  );
}
