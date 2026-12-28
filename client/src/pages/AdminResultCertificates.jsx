import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AdminCertificates from '../components/AdminCertificates';
import Navbar from '../components/Navbar';
import { apiRequest } from '../lib/api';
import '../css/SiteVersions.css';
import '../css/AdminEventAfter.css';

// /admin/results/:id/certificates: certificates for a competition, from its results.
export default function AdminResultCertificates() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => apiRequest(`/results/admin/${id}/certificates`).then((r) => { setData(r); setError(''); }).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <Navbar />
      <main className="sv-page">
        <div className="container sv-body aea">
          <header className="sv-head">
            <h1>{data?.event.title || 'Certificates'}</h1>
            <p className="sv-muted">
              {data && `${data.attended} ${data.attended === 1 ? 'person' : 'people'} on the results board can get a certificate. `}
              <Link to="/admin/results">Back to results</Link>
            </p>
          </header>
          {error && <p className="sv-msg is-error" role="alert">{error}</p>}
          {!data && !error && <p className="sv-muted">Loading…</p>}
          {data && <AdminCertificates base={`/results/admin/${id}`} changeAt="/results/admin/certificates" data={data} onChange={setData} />}
        </div>
      </main>
    </>
  );
}
