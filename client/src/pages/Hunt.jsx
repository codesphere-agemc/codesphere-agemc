import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import HuntClue from '../components/HuntClue';
import HuntPages from '../components/HuntPages';
import HuntPractice from '../components/HuntPractice';
import HuntRewards from '../components/HuntRewards';
import Medal3D from '../components/Medal3D';
import { useAuth } from '../context/AuthContext';
import { currentClue, getHunt, huntPreview, huntTime, until } from '../lib/hunt';
import { medalImage, MEDALS } from '../lib/medal';
import { isAdminUser } from '../lib/roles';
import { useSeo } from '../lib/seo';
import { shareLink } from '../lib/share';
import '../css/Hunt.css';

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

// The one thing to do now.
function NextStep({ hunt, now, onOpen, onLook, onPractice }) {
  if (hunt.ended || hunt.finishedAt) return null;
  const clue = currentClue(hunt);
  const next = hunt.days.find((d) => !d.open);
  const clock = next ? `Clue ${next.day} opens in ${until(next.opensAt - now)}, on ${huntTime(next.opensAt)}.` : '';
  let step;
  if (!hunt.signedIn) {
    step = { title: 'Sign in to play', text: clue ? 'A clue is open now.' : clock, act: <><Link className="hu-btn is-main" to="/login">Sign in</Link><Link className="hu-btn" to="/register">Join CodeSphere</Link></> };
  } else if (clue?.found) {
    step = { title: `You found clue ${clue.day}`, text: 'Solve its puzzle to get the piece.', act: <button type="button" className="hu-btn is-main" onClick={() => onOpen(clue.day)}>Solve it</button> };
  } else if (clue) {
    step = { title: clue.riddle, text: `That is the riddle for clue ${clue.day}. Which page does it mean?`, act: <button type="button" className="hu-btn is-main" onClick={() => onLook(clue)}>Go looking</button> };
  } else if (now < hunt.startsAt) {
    step = { title: `The first clue opens in ${until(hunt.startsAt - now)}`, text: `${huntTime(hunt.startsAt)}. You will get a notification. Until then, try the practice clue.`, act: <button type="button" className="hu-btn is-main" onClick={onPractice}>Try the practice clue</button> };
  } else {
    step = { title: 'Every open clue is solved', text: clock };
  }
  return (
    <section className="hu-next" aria-label="What to do now">
      <div><h2>{step.title}</h2><p>{step.text}</p></div>
      {step.act && <div className="hu-actions">{step.act}</div>}
    </section>
  );
}

function HowToPlay({ on, setOn }) {
  return (
    <section aria-labelledby="hu-how">
      <h2 id="hu-how">How to play</h2>
      <ol className="hu-steps">
        <li>
          <div className="hu-pic" aria-hidden="true"><span className="hu-pic-riddle">“I am on the<br />page you are<br />reading…”</span></div>
          <h3>Read the riddle</h3>
          <p>A new one opens every evening at 7. It points to a page of this site.</p>
        </li>
        <li>
          <div className="hu-pic" aria-hidden="true"><span className="hu-pic-page"><i /><i /><i /><b>{'{ ? }'}</b></span></div>
          <h3>Find the page</h3>
          <p>Go there and look for <span className="hu-mono">{'{ ? }'}</span> at the right edge. Tap it.</p>
        </li>
        <li>
          <div className="hu-pic" aria-hidden="true"><span className="hu-pic-piece">a3</span></div>
          <h3>Solve the puzzle</h3>
          <p>A right answer gives you a piece of the commit. Five pieces finish the hunt.</p>
        </li>
      </ol>
      <HuntPractice on={on} setOn={setOn} />
    </section>
  );
}

function Day({ day, signedIn, now, ended, onOpen, onLook }) {
  const state = day.solved ? 'solved' : day.open ? 'open' : 'closed';
  return (
    <li className={`hu-day is-${state}`}>
      <span className="hu-sign" aria-hidden="true">{day.solved ? '+' : day.open ? '-' : <i className="bi bi-lock" />}</span>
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
      {day.open && !day.found && !day.needs?.length && signedIn && !ended && (
        <button type="button" className="hu-btn" onClick={() => onLook(day)}>Go looking</button>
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
  const [practising, setPractising] = useState(false);
  const [looking, setLooking] = useState(null); // the clue whose page they are after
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
  const practise = () => {
    setPractising(true);
    document.getElementById('practice')?.scrollIntoView({ block: 'center' });
  };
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
        </div>

        {error && !hunt && <p role="alert">{error} <button type="button" className="hu-btn" onClick={load}>Try again</button></p>}
        {!hunt && !error && <p className="hu-quiet" role="status">Reading the log…</p>}

        {hunt && (
          <>
            <NextStep hunt={hunt} now={now} onOpen={setClue} onLook={setLooking} onPractice={practise} />
            <Commit days={hunt.days} finished={finished} />
            {!hunt.ended && !finished && <HowToPlay on={practising} setOn={setPractising} />}

            <section aria-labelledby="hu-clues">
              <h2 id="hu-clues">Clues</h2>
              {hunt.ended && !finished && <p className="hu-quiet">The hunt ended on 10 January. Thank you for looking.</p>}
              {!hunt.ended && !finished && (
                <p className="hu-quiet">{started ? 'Start with any open clue.' : 'The riddles appear here.'} Older clues stay open until 10 January.</p>
              )}
              <ol className="hu-days">
                {hunt.days.map((d) => <Day key={d.day} day={d} signedIn={hunt.signedIn} now={now} ended={hunt.ended} onOpen={setClue} onLook={setLooking} />)}
              </ol>
            </section>

            <HuntRewards xp={hunt.xp} />

            <section aria-labelledby="hu-rules">
              <h2 id="hu-rules">Rules</h2>
              <ul className="hu-rules">
                <li>Clues open at 7 PM on 1 to 5 January. You can start late: the hunt closes at the end of 10 January.</li>
                <li>The hint for a clue opens a day later, together with the next clue.</li>
                <li>After 3 wrong answers you wait 30 seconds. The wait grows, up to 5 minutes.</li>
                <li>Everyone gets different numbers, so a friend’s answer won’t work for you.</li>
                <li>Clue 5 needs the pieces from the first four.</li>
                <li>Places go to the first members who finish. The CodeSphere team can play, but takes no place.</li>
              </ul>
            </section>

            <section aria-labelledby="hu-first">
              <h2 id="hu-first">First to restore it</h2>
              {hunt.first.length ? (
                <ol className="hu-first">
                  {hunt.first.map((f) => <Finisher key={f.place} {...f} />)}
                </ol>
              ) : <p className="hu-quiet">Nobody yet. The last clue opens {huntTime(hunt.days[4].opensAt)}.</p>}
            </section>
          </>
        )}
      </div>
      {looking && <HuntPages day={looking} onClose={() => setLooking(null)} />}
      {clue && <HuntClue day={clue} onClose={() => { setClue(null); load(); }} />}
    </main>
  );
}
