import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import HuntClue from '../components/HuntClue';
import Medal3D from '../components/Medal3D';
import { useAuth } from '../context/AuthContext';
import { getHunt, huntPreview, huntTime } from '../lib/hunt';
import { medalImage, MEDALS } from '../lib/medal';
import { isAdminUser } from '../lib/roles';
import { useSeo } from '../lib/seo';
import { shareLink } from '../lib/share';
import '../css/Hunt.css';

function until(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days) return `${days}d ${hours}h`;
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

// The commit, as git would print it. What is still lost is blacked out.
function Commit({ days, finished }) {
  const have = days.filter((d) => d.piece).length;
  return (
    <section className={`hu-commit ${finished ? 'is-whole' : ''}`} aria-label={`Commit id: ${have} of 5 pieces found`}>
      <p className="hu-hash">
        <span className="hu-word">commit</span>
        <span className="hu-slots">
          {days.map((d) => <b key={d.day} className={d.piece ? 'is-found' : ''}>{d.piece || '??'}</b>)}
        </span>
      </p>
      <dl>
        <dt>Author:</dt><dd>CodeSphere, AGEMC</dd>
        <dt>Date:</dt><dd>Fri Jan 1 00:00:07 2027 +0530</dd>
      </dl>
      {finished
        ? <p className="hu-commit-message">First commit of 2027. Made by everyone who looked for it.</p>
        : <p className="hu-commit-message"><span className="visually-hidden">Message still lost.</span><i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" /></p>}
    </section>
  );
}

function Day({ day, signedIn, now, ended, onOpen }) {
  const state = day.solved ? 'solved' : day.open ? 'open' : 'closed';
  return (
    <li className={`hu-day is-${state}`}>
      <span className="hu-sign" aria-hidden="true">{day.solved ? '+' : day.open ? '-' : ' '}</span>
      <div>
        <h3>{day.open ? day.title : `Clue ${day.day}`}</h3>
        {day.solved && <p>Found. Piece {day.day} is <b className="hu-mono">{day.piece}</b>.</p>}
        {!day.solved && day.open && (
          <p>{day.riddle}{day.needs?.length > 0 && signedIn && !ended ? ' You need the first four pieces to read it.' : ''}</p>
        )}
        {!day.open && <p>Opens {huntTime(day.opensAt)}{day.opensAt - now < 86400000 ? `, in ${until(day.opensAt - now)}` : ''}</p>}
      </div>
      {day.open && day.found && signedIn && (
        <button type="button" className="hu-btn" onClick={() => onOpen(day.day)}>{day.solved ? 'Look again' : 'Solve it'}</button>
      )}
    </li>
  );
}

// The first ten, with their medal beside the first three.
function Finisher({ place, name, at }) {
  const [medal] = useState(() => (MEDALS[place] ? medalImage(96, place).toDataURL() : ''));
  return (
    <li>
      <b>{place}</b>
      {medal && <img src={medal} alt={`${MEDALS[place]} medal`} width="30" height="30" />}
      <span>{name}</span> <time dateTime={new Date(at).toISOString()}>{huntTime(at)}</time>
    </li>
  );
}

// /hunt: The Lost Commit, 1 to 10 January 2027.
export default function Hunt() {
  useSeo({ title: 'The Lost Commit', path: '/hunt', description: 'CodeSphere’s New Year treasure hunt: five clues hidden across the site, one every evening from 1 to 5 January.', noindex: true });
  const { user, token } = useAuth();
  const [params] = useSearchParams();
  const admin = isAdminUser(user);
  const [hunt, setHunt] = useState(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [clue, setClue] = useState(null);
  const [copied, setCopied] = useState('');
  const [preview, setPreview] = useState(() => {
    if (params.get('preview') === '1' && admin) return huntPreview(true);
    return admin ? huntPreview() : huntPreview(false);
  });

  const load = useCallback(() => getHunt(token, { fresh: true }).then((r) => {
    setHunt(r);
    setNow(Date.now() + r.offset);
    setError('');
  }).catch((e) => setError(e.message)), [token]);
  useEffect(() => { load(); }, [load, preview]);

  // The times on the page, and a fresh look when the next clue opens.
  const next = hunt?.days?.find((d) => !d.open)?.opensAt || 0;
  const offset = hunt?.offset || 0;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + offset), 15000);
    const wait = next - Date.now() - offset;
    const opening = next && wait < 86400000 ? setTimeout(load, Math.max(0, wait) + 500 + Math.random() * 3000) : null;
    return () => { clearInterval(timer); clearTimeout(opening); };
  }, [next, offset, load]);

  if (hunt && !hunt.open) return <Navigate to="/" replace />;

  const finished = Boolean(hunt?.finishedAt);
  const started = hunt && now >= hunt.startsAt;
  const prize = Boolean(hunt) && !finished && !hunt.ended;
  const share = async () => {
    const done = await shareLink({ title: 'The Lost Commit', text: `I restored the lost commit${hunt.place ? ` as no. ${hunt.place}` : ''}. Your turn:`, path: '/hunt' });
    if (done === 'copied') setCopied('Link copied.');
  };

  return (
    <main className="hu-page">
      <header className="hu-top">
        <Link to="/"><i className="bi bi-arrow-left" aria-hidden="true" /> CodeSphere</Link>
        {preview && (
          <button type="button" className="hu-btn" onClick={() => { huntPreview(false); setPreview(false); }}>Preview: every clue open. Stop</button>
        )}
      </header>

      <div className="hu-body">
        <div className={`hu-intro ${finished && MEDALS[hunt.place] ? 'has-medal' : ''}`}>
          <h1>The Lost Commit</h1>
          {finished ? (
            <p>{hunt.place ? <>You were <b>number {hunt.place}</b> to put it back together.</> : 'You put it back together.'} {hunt.xp} XP and the First Commit 2027 badge are yours.</p>
          ) : (
            <p>Seven seconds after midnight, the first commit of 2027 disappeared. Its id broke into five pieces, and each one is hiding on a page of this site behind a small puzzle.</p>
          )}
          {finished && (
            <p className="hu-actions">
              {hunt.certificate && <Link className="hu-btn is-main" to={`/certificate/${hunt.certificate}`}>Your certificate</Link>}
              <button type="button" className={`hu-btn ${hunt.certificate ? '' : 'is-main'}`} onClick={share}>Share</button> <span role="status">{copied}</span>
            </p>
          )}
          {finished && MEDALS[hunt.place] && <Medal3D place={hunt.place} line={hunt.days.map((d) => d.piece).join('')} />}
          {hunt && !hunt.signedIn && !hunt.ended && (
            <p className="hu-actions"><Link className="hu-btn is-main" to="/register">Join to play</Link><Link className="hu-btn" to="/login">Sign in</Link></p>
          )}
        </div>

        {error && !hunt && <p role="alert">{error} <button type="button" className="hu-btn" onClick={load}>Try again</button></p>}
        {!hunt && !error && <p className="hu-quiet" role="status">Reading the log…</p>}

        {hunt && (
          <>
            <Commit days={hunt.days} finished={finished} />

            <section aria-labelledby="hu-clues">
              <h2 id="hu-clues">Clues</h2>
              {hunt.ended && !finished && <p className="hu-quiet">The hunt ended on 10 January. Thank you for looking.</p>}
              {!hunt.ended && !finished && (
                <p className="hu-quiet">{started
                  ? 'Read the riddle, go to the page it means, and look for the scrap of code at the edge of the screen.'
                  : 'One clue opens every evening at 7. Each riddle leads you to a page.'} Older clues stay open until 10 January.</p>
              )}
              <ol className="hu-days">
                {hunt.days.map((d) => <Day key={d.day} day={d} signedIn={hunt.signedIn} now={now} ended={hunt.ended} onOpen={setClue} />)}
              </ol>
            </section>

            <section aria-labelledby="hu-first" className={prize ? 'hu-prizes' : ''}>
              <h2 id="hu-first">First to restore it</h2>
              {hunt.first.length ? (
                <ol className="hu-first">
                  {hunt.first.map((f) => <Finisher key={f.place} {...f} />)}
                </ol>
              ) : <p className="hu-quiet">Nobody yet. The last clue opens {huntTime(hunt.days[4].opensAt)}.</p>}
              <p className="hu-quiet">Everyone who finishes gets {hunt.xp} XP and a badge. The first {hunt.goldPlaces} also get a gold badge and a certificate with their name on it, and the first 3 a digital medal with their commit id on the back.</p>
              {prize && <Medal3D place={1} caption="For the first to finish" />}
            </section>
          </>
        )}
      </div>
      {clue && <HuntClue day={clue} onClose={() => { setClue(null); load(); }} />}
    </main>
  );
}
