import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import logo from '../assets/logo.webp';
import CertificateShare from '../components/CertificateShare';
import CertificateSheet from '../components/CertificateSheet';
import { apiRequest } from '../lib/api';
import { certificatePath } from '../lib/certificate';
import { certificateReason, drawEventCertificate, eventCertificateFile, eventDates, eventKind, PARTICIPANT } from '../lib/eventCertificate';
import { useSeo } from '../lib/seo';
import '../css/EventDay.css';

// /certificate/EV-…: a certificate for an event or a competition. Anyone with the link
// can open it, so it also shows that a printed one is real.
export default function EventCertificate() {
  const { code } = useParams();
  const [found, setFound] = useState(null); // { code, cert } or { code, error }
  useSeo({ title: 'Certificate', path: certificatePath(code), description: 'A CodeSphere event certificate.', noindex: true });

  useEffect(() => {
    let gone = false;
    apiRequest(`/events/certificates/${encodeURIComponent(code)}`)
      .then((cert) => { if (!gone) setFound({ code, cert }); })
      .catch((error) => { if (!gone) setFound({ code, error }); });
    return () => { gone = true; };
  }, [code]);

  const current = found?.code === code ? found : null;
  const cert = current?.cert;
  const status = current?.error?.status;

  return (
    <main className="ed-page ed-proof">
      <Link to="/" className="ed-logo"><img src={logo} alt="CodeSphere" /></Link>
      {!current && <p className="ed-soft" role="status">Looking for the certificate…</p>}
      {current?.error && (
        <div className="ed-proof-head">
          <h1>{status === 410 ? 'No longer valid' : status === 404 ? 'No certificate here' : 'That didn’t load'}</h1>
          <p className="ed-soft">{current.error.message}{status === 404 && ' Check the link and try again.'}</p>
        </div>
      )}
      {cert && (
        <>
          <div className="ed-proof-head">
            <h1>{cert.name}</h1>
            <p>This certificate is real. {cert.name} {certificateReason(cert)} <strong>{cert.title}</strong>, {eventKind(cert)}, on {eventDates(cert)}.</p>
          </div>
          <CertificateSheet
            cert={cert}
            draw={drawEventCertificate}
            makeFile={eventCertificateFile}
            label={`Certificate for ${cert.name}, who ${certificateReason(cert)} ${cert.title} on ${eventDates(cert)}. Code ${cert.code}.`}
            button="ed-btn"
            row="ed-actions"
          />
          <CertificateShare
            cert={cert}
            title={cert.award && cert.award !== PARTICIPANT ? `${cert.title}: ${cert.award}` : cert.title}
            text={`${cert.mine ? 'I' : cert.name} ${certificateReason(cert)} ${cert.title}. Here is the certificate from CodeSphere.`}
            issuedAt={cert.issuedAt}
            makeFile={eventCertificateFile}
          />
        </>
      )}
    </main>
  );
}
