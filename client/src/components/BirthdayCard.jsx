import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNotice } from '../context/NoticeContext';
import { birthdayCardFile, CARD, drawBirthdayCard } from '../lib/birthdayCard';
import { photoUrlOf } from '../lib/avatar';
import { saveFile } from '../lib/saveFile';
import { sharePicture } from '../lib/share';

// The member's birthday card, to share or keep.
export default function BirthdayCard() {
  const { user } = useAuth();
  const { showNotice } = useNotice();
  const canvas = useRef(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState('');
  const photo = photoUrlOf(user);

  useEffect(() => {
    let alive = true;
    // Drawn aside, so a slower earlier drawing can't land on top.
    const page = document.createElement('canvas');
    drawBirthdayCard(page, { name: user.name, profileImage: photo }).then(() => {
      if (!alive || !canvas.current) return;
      canvas.current.width = CARD.width;
      canvas.current.height = CARD.height;
      canvas.current.getContext('2d').drawImage(page, 0, 0);
      setReady(true);
    }).catch(() => {});
    return () => { alive = false; };
  }, [user.name, photo]);

  const run = async (kind, work) => {
    setBusy(kind);
    try {
      await work(await birthdayCardFile(canvas.current));
    } catch (error) {
      showNotice({ tone: 'error', kicker: 'Birthday card', title: 'That didn’t work', message: error.message || 'Try again.' });
    } finally {
      setBusy('');
    }
  };
  const share = () => run('share', (file) => sharePicture(file, { title: 'My birthday card', text: 'It’s my birthday, and I’m celebrating with CodeSphere!', path: '/' }));
  const save = () => run('save', (file) => saveFile(file, file.name));

  return (
    <div className="bday-card">
      <canvas ref={canvas} width={CARD.width} height={CARD.height} role="img" aria-label={`Birthday card for ${user.name}`} />
      <div>
        <h3>Your birthday card</h3>
        <p>Your name and photo, no age.</p>
        <div className="bday-actions">
          <button type="button" className="bday-button" onClick={share} disabled={!ready || Boolean(busy)}><i className="bi bi-share" aria-hidden="true" /> Share</button>
          <button type="button" className="bday-button is-plain" onClick={save} disabled={!ready || Boolean(busy)}><i className="bi bi-download" aria-hidden="true" /> Download</button>
        </div>
      </div>
    </div>
  );
}
