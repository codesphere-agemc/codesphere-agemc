import { Link } from 'react-router-dom';
import { MY_STATUS, typeOf } from '../lib/buildChallenges';

// One Build Challenge in the Project Hub grid.
export default function ChallengeCard({ c }) {
  const type = typeOf(c.type);
  const mine = MY_STATUS[c.my?.status] || MY_STATUS.new;
  return (
    <article className="ph-guided bc-card">
      <div className="ph-chips">
        <span className={`ph-chip bc-type type-${c.type}`}><i className={`bi ${type.icon}`} aria-hidden="true" /> {type.label}</span>
        <span className={`ph-chip bc-diff diff-${c.difficulty.toLowerCase()}`}>{c.difficulty}</span>
        <span className="ph-chip"><i className="bi bi-clock" aria-hidden="true" /> {c.minutes} min</span>
      </div>
      <h3><Link to={`/projects/challenges/${c.slug}`} className="ph-stretch">{c.title}</Link></h3>
      <p className="ph-summary">{c.summary}</p>
      <p className="ph-stack">{c.topics.join(' · ')}</p>
      <div className="ph-guided-foot">
        <span className="bc-xp"><i className="bi bi-gem" aria-hidden="true" /> {c.xp} XP</span>
        {c.my?.status && c.my.status !== 'new'
          ? <span className={`bc-status tone-${mine.tone}`}>{c.my.status === 'passed' && <i className="bi bi-check-circle-fill" aria-hidden="true" />} {mine.label}</span>
          : <span className="ph-start">Start <i className="bi bi-arrow-right" aria-hidden="true" /></span>}
      </div>
    </article>
  );
}
