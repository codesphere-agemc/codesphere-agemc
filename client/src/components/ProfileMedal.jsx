import Medal3D from './Medal3D';
import { MEDALS } from '../lib/medal';
import '../css/Hunt.css';

// On a profile: the 3D medal of one of the first three in the Lost Commit hunt.
export default function ProfileMedal({ medal }) {
  if (!MEDALS[medal?.place]) return null;
  return (
    <section className="hu-profile-medal" aria-label="The Lost Commit medal">
      <Medal3D place={medal.place} line={medal.line} />
      <p>Number {medal.place} to restore the Lost Commit</p>
    </section>
  );
}
