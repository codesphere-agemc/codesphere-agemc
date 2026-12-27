import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import logo from '../assets/logo.webp';
import CertificateSheet from '../components/CertificateSheet';
import { apiRequest } from '../lib/api';
import { certificatePath } from '../lib/certificate';
import { drawEventCertificate, eventCertificateFile, eventDates, eventKind } from '../lib/eventCertificate';
import { useSeo } from '../lib/seo';
import { shareLink } from '../lib/share';
import '../css/EventDay.css';

// /certificate/EV-…: a certificate for attending an event. Anyone with the link
// can open it, so it also shows that a printed one is real.
export default function EventCertificate() {
  const { code } = useParams();
  const [found, setFound] = useState(null); // { code, cert } or { code, error }
  const [copied, setCopied] = useState(false);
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
  const share = async () => {
    const done = await shareLink({ title: cert.title, text: `${cert.name} attended ${cert.title} with CodeSphere.`, path: certificatePath(cert.code) });
    setCopied(done === 'copied');
  };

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
            <p>This certificate is real. CodeSphere gave it for attending <strong>{cert.title}</strong>, {eventKind(cert)}, on {eventDates(cert)}.</p>
          </div>
          <CertificateSheet
            cert={cert}
            draw={drawEventCertificate}
            makeFile={eventCertificateFile}
            label={`Certificate for ${cert.name}, who attended ${cert.title} on ${eventDates(cert)}. Code ${cert.code}.`}
            button="ed-btn"
            row="ed-actions"
          >
            <button type="button" className="ed-btn" onClick={share}>Share</button>
            {copied && <span role="status">Link copied.</span>}
          </CertificateSheet>
        </>
      )}
    </main>
  );
}
