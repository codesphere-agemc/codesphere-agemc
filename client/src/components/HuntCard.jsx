import { Link } from 'react-router-dom';
import { huntStep } from '../lib/hunt';
import { useHunt } from '../lib/useHunt';
import '../css/Hunt.css';

// The way to the Lost Commit (/hunt) from the home page and the dashboard, while
// the hunt is on.
export default function HuntCard({ home = false }) {
  const { hunt, now } = useHunt();
  if (!hunt) return null;
  const { title, text, go } = huntStep(hunt, now);
  const card = (
    <section className={`hu-card ${home ? 'is-home' : ''}`} aria-labelledby="hu-card-title">
      <div>
        <h2 id="hu-card-title">The Lost Commit: treasure hunt</h2>
        <p className="hu-card-now">{title}</p>
        <p>{text}</p>
        {home && !hunt.finishedAt && <p>Finish it for a badge and {hunt.xp} XP. The first {hunt.goldPlaces} get a certificate, and the first 3 a medal.</p>}
      </div>
      <div className="hu-card-side">
        <p className="hu-slots" aria-hidden="true">{hunt.days.map((d) => <b key={d.day} className={d.piece ? 'is-found' : ''}>{d.piece || '??'}</b>)}</p>
        <Link className="hu-btn is-main" to="/hunt">{go}</Link>
      </div>
    </section>
  );
  return home ? <div className="container hu-card-wrap">{card}</div> : card;
}
