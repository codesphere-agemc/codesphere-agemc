import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { drawCertificate, HEIGHT, sampleCertificate, WIDTH } from '../lib/certificate';
import { medalImage, MEDALS } from '../lib/medal';
import Medal3D from './Medal3D';

const BADGES = [
  { emoji: '🎆', name: 'First Commit 2027', who: 'Everyone who finishes' },
  { emoji: '✨', name: 'First Commit 2027: First Ten', who: 'The first 10' },
];

// Everything there is to win, as it really looks.
export default function HuntRewards({ xp }) {
  const [place, setPlace] = useState(1);
  const [medals] = useState(() => [1, 2, 3].map((n) => ({ place: n, name: MEDALS[n], image: medalImage(160, n).toDataURL() })));
  const sheet = useRef(null);
  useEffect(() => { drawCertificate(sheet.current, sampleCertificate(1)); }, []);

  return (
    <section aria-labelledby="hu-rewards" className="hu-rewards">
      <h2 id="hu-rewards">Rewards</h2>
      <div className="hu-reward is-medal">
        <Medal3D key={place} place={place} line="2027c0de01" caption={`${MEDALS[place][0].toUpperCase()}${MEDALS[place].slice(1)}, place ${place}`} />
        <div>
          <h3>A digital medal</h3>
          <p>For the first 3 to finish, with their own commit id on the back. It stays on their profile.</p>
          <div className="hu-medals" role="group" aria-label="Which medal to look at">
            {medals.map((m) => (
              <button key={m.place} type="button" aria-pressed={place === m.place} onClick={() => setPlace(m.place)}>
                <img src={m.image} alt="" width="56" height="56" /> {m.name[0].toUpperCase()}{m.name.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="hu-reward is-certificate">
        <div>
          <h3>A certificate</h3>
          <p>For the first 10, with their name, place and commit id. It can be downloaded, printed and shared, and anyone can check that it is real.</p>
          <Link className="hu-btn" to="/certificate/sample">See it full size</Link>
        </div>
        <Link to="/certificate/sample" aria-label="See the sample certificate full size" className="hu-sheet">
          <canvas ref={sheet} width={WIDTH} height={HEIGHT} aria-hidden="true" />
        </Link>
      </div>
      <div className="hu-reward">
        <h3>Badges and XP</h3>
        <ul className="hu-badges">
          {BADGES.map((b) => <li key={b.name}><span aria-hidden="true">{b.emoji}</span><div><b>{b.name}</b><p>{b.who}</p></div></li>)}
          <li><span aria-hidden="true">⚡</span><div><b>{xp} XP</b><p>Everyone who finishes</p></div></li>
        </ul>
      </div>
    </section>
  );
}
