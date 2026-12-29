import { useState } from 'react';
import { certificatePath } from '../lib/certificateLink';
import { siteOrigin } from '../lib/platform';
import { canSharePicture, linkedinProfileUrl, sharePicture, shareTargets } from '../lib/share';
import '../css/CertificateShare.css';

// Under a certificate: post it on LinkedIn, X, Threads and more. Its owner can
// also add it to their LinkedIn profile.
export default function CertificateShare({ cert, title, text, issuedAt, makeFile }) {
  const [message, setMessage] = useState('');
  const [withPicture] = useState(canSharePicture);
  const path = certificatePath(cert.code);
  const url = `${siteOrigin()}${path}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Link copied.');
    } catch {
      window.prompt('Copy this link:', url);
    }
  };
  const picture = async () => {
    setMessage('Making the picture…');
    try {
      const { file, name } = await makeFile(cert, 'post');
      await sharePicture(new File([file], name, { type: 'image/png' }), { title, text, path });
      setMessage('');
    } catch {
      setMessage('Could not make the picture. Try again.');
    }
  };

  return (
    <section className="cs-share" aria-labelledby="cs-share-title">
      <h2 id="cs-share-title">{cert.mine ? 'Share your certificate' : 'Share this certificate'}</h2>
      {cert.mine && (
        <a className="cs-profile" href={linkedinProfileUrl({ name: title, code: cert.code, url, issuedAt })} target="_blank" rel="noopener noreferrer">
          <i className="bi bi-linkedin" aria-hidden="true" /> Add to your LinkedIn profile
        </a>
      )}
      <ul>
        {shareTargets({ title, message: text, url }).map((t) => (
          <li key={t.label}><a href={t.href} target="_blank" rel="noopener noreferrer"><i className={`bi ${t.icon}`} aria-hidden="true" /> {t.label}</a></li>
        ))}
        {withPicture && <li><button type="button" onClick={picture}><i className="bi bi-instagram" aria-hidden="true" /> Instagram and other apps</button></li>}
        <li><button type="button" onClick={copy}><i className="bi bi-link-45deg" aria-hidden="true" /> Copy link</button></li>
      </ul>
      <p role="status">{message}</p>
    </section>
  );
}
