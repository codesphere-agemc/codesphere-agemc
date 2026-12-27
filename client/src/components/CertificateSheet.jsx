import { useEffect, useRef, useState } from 'react';
import { certificateDate, certificateFile, drawCertificate, HEIGHT, nth, WIDTH } from '../lib/certificate';
import { saveFile } from '../lib/saveFile';
import '../css/Certificate.css';

const huntLabel = (cert) => `Certificate for ${cert.name}, the ${nth(cert.place)} member of CodeSphere to restore the first commit of 2027. Commit ${cert.commit}, ${certificateDate(cert.finishedAt)}.`;

// A certificate on the page, with buttons to keep it. Draws the hunt's
// certificate unless told otherwise (pages/EventCertificate.jsx).
export default function CertificateSheet({ cert, children, draw = drawCertificate, makeFile = certificateFile, label = huntLabel(cert), button = 'hu-btn', row = 'hu-actions' }) {
  const canvasRef = useRef(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => { draw(canvasRef.current, cert); }, [cert, draw]);

  const save = async (type) => {
    setBusy(type);
    setMessage('');
    try {
      // Let the button say it is working before the drawing starts.
      await new Promise((resolve) => { setTimeout(resolve, 30); });
      const { file, name } = await makeFile(cert, type);
      await saveFile(file, name);
    } catch (error) {
      // Closing the app's share sheet isn't a problem.
      if (!/cancel/i.test(error?.message || '')) setMessage('Could not make the file. Try again.');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="ct-sheet">
      <canvas
        ref={canvasRef}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label={label}
      />
      <div className={row}>
        <button type="button" className={`${button} is-main`} disabled={Boolean(busy)} onClick={() => save('pdf')}>{busy === 'pdf' ? 'Making the PDF…' : 'Download PDF'}</button>
        <button type="button" className={button} disabled={Boolean(busy)} onClick={() => save('png')}>{busy === 'png' ? 'Making the image…' : 'Save as image'}</button>
        {children}
        <span role="status">{message}</span>
      </div>
    </div>
  );
}
