import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import CertificateSheet from '../components/CertificateSheet';
import Medal3D from '../components/Medal3D';
import { apiRequest } from '../lib/api';
import { certificateDate, certificatePath, nth } from '../lib/certificate';
import { MEDALS } from '../lib/medal';
import { useSeo } from '../lib/seo';
import { shareLink } from '../lib/share';
import '../css/Hunt.css';

// Shows what a certificate looks like: /certificate/sample?place=2
const sample = (place) => ({
  sample: true, code: 'sample', name: 'Your Name', place: Math.min(10, Math.max(1, Math.round(Number(place)) || 1)), finishedAt: '2027-01-05T19:20:27+05:30', commit: '2027c0de01',
});

// /certificate/:code: a First Commit 2027 certificate. Anyone with the link can
// open it, so it also shows that a printed certificate is real.
export default function Certificate() {
  const { code } = useParams();
  const [params] = useSearchParams();
  const place = params.get('place');
  const isSample = code === 'sample';
  const [found, setFound] = useState(null); // { code, cert } or { code, error }
  const [copied, setCopied] = useState('');
  const [example, setExample] = useState(() => sample(place));
  if (isSample && example.place !== sample(place).place) setExample(sample(place));
  useSeo({ title: 'Certificate', path: certificatePath(code), description: 'A First Commit 2027 certificate from CodeSphere.', noindex: true });

  useEffect(() => {
    if (isSample) return undefined;
    let gone = false;
    apiRequest(`/hunt/certificate/${encodeURIComponent(code)}`)
      .then((cert) => { if (!gone) setFound({ code, cert }); })
      .catch((error) => { if (!gone) setFound({ code, error: error.message }); });
    return () => { gone = true; };
  }, [code, isSample]);

  const current = found?.code === code ? found : null;
  const cert = isSample ? example : current?.cert;
  const share = async () => {
    const done = await shareLink({ title: 'First Commit 2027', text: `${cert.name} was the ${nth(cert.place)} to restore CodeSphere’s first commit of 2027.`, path: certificatePath(cert.code) });
    if (done === 'copied') setCopied('Link copied.');
  };

  return (
    <main className="hu-page">
      <header className="hu-top">
        <Link to="/"><i className="bi bi-arrow-left" aria-hidden="true" /> CodeSphere</Link>
      </header>
      <div className="hu-body ct-body">
        {!cert && !current?.error && <p className="hu-quiet" role="status">Looking for the certificate…</p>}
        {current?.error && (
          <div className="hu-intro">
            <h1>No certificate here</h1>
            <p>{current.error}{/no certificate/.test(current.error) ? ' Check the link and try again.' : ''}</p>
          </div>
        )}
        {cert && (
          <>
            <div className="hu-intro">
              <h1>{isSample ? 'What the first ten get' : cert.name}</h1>
              {isSample
                ? <p>This is a sample. The first ten to finish The Lost Commit get one with their own name and commit id.</p>
                : <p>This certificate is real. CodeSphere gave it on {certificateDate(cert.finishedAt)} to the {nth(cert.place)} member to put the first commit of 2027 back together.</p>}
              {isSample && (
                <p className="hu-actions">
                  {[1, 2, 3, 4].map((n) => <Link key={n} className="hu-btn" to={`/certificate/sample?place=${n}`} aria-current={n === Math.min(4, cert.place) ? 'page' : undefined}>{n === 4 ? 'Places 4 to 10' : `Place ${n}`}</Link>)}
                </p>
              )}
            </div>
            <CertificateSheet cert={cert}>
              {!isSample && <button type="button" className="hu-btn" onClick={share}>Share</button>}
              {copied && <span role="status">{copied}</span>}
            </CertificateSheet>
            {MEDALS[cert.place] && <Medal3D key={cert.place} place={cert.place} line={cert.commit} />}
          </>
        )}
      </div>
    </main>
  );
}
