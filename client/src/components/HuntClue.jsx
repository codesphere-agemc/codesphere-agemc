import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { celebrateBadges } from '../lib/badges';
import { huntTime, openClue, sendAnswer } from '../lib/hunt';
import '../css/Hunt.css';

// Plain text with ``` blocks of code.
function ClueText({ text }) {
  return text.split('```').map((part, i) => {
    const key = `${i}-${part.length}`;
    if (i % 2) return <pre key={key} className="hu-code"><code>{part.replace(/^\n|\n$/g, '')}</code></pre>;
    return part.trim() ? <p key={key}>{part.trim()}</p> : null;
  });
}

// One clue in a window: read it, answer it, get the piece.
// path: the page it was found on (not needed for a clue found before).
// practice: a clue from practiceClue(), answered here instead of on the server.
export default function HuntClue({ day, path, practice, onClose, onSolved }) {
  const dialog = useRef(null);
  const input = useRef(null);
  const id = useId();
  const [clue, setClue] = useState(practice?.clue || null);
  const [answer, setAnswer] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [found, setFound] = useState(null);

  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus(); // not the close button
    if (practice) return undefined;
    let alive = true;
    openClue(day, path).then((c) => {
      if (!alive) return;
      setClue(c);
      if (c.solved) setFound(c);
      if (c.lockedMs) {
        setNow(Date.now());
        setWaitUntil(Date.now() + c.lockedMs);
      }
    }).catch((e) => { if (alive) setMessage(e.message); });
    return () => { alive = false; };
  }, [day, path, practice]);

  const wait = Math.max(0, Math.ceil((waitUntil - now) / 1000));
  const waiting = wait > 0;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [waiting]);

  const lock = (ms) => {
    setNow(Date.now());
    setWaitUntil(Date.now() + ms);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy || waiting) return;
    if (!answer.trim()) {
      setMessage('Type your answer first.');
      input.current?.focus();
      return;
    }
    if (practice) {
      if (Number(answer.trim()) === practice.answer) {
        setFound(practice.found);
        onSolved?.(practice.found);
      } else {
        setMessage('Not it. Try again, or open the hint.');
        input.current?.select();
      }
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await sendAnswer(day, answer);
      if (result.right) {
        setFound(result);
        celebrateBadges(result.newBadges);
        onSolved?.(result);
        return;
      }
      if (result.lockedMs) lock(result.lockedMs);
      setMessage(result.lockedMs ? 'Not it. Take a short break and check your working.'
        : `Not it.${result.triesLeft ? ` ${result.triesLeft} more ${result.triesLeft === 1 ? 'try' : 'tries'} before a short wait.` : ''}`);
      input.current?.select();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog ref={dialog} tabIndex={-1} className="hu-dialog" aria-labelledby={`${id}-title`} onClose={onClose} onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="hu-dialog-body">
        <header>
          <span>{practice ? 'Practice clue' : `Clue ${day} of 5`}</span>
          <button type="button" className="hu-close" onClick={() => dialog.current.close()} aria-label="Close"><i className="bi bi-x-lg" aria-hidden="true" /></button>
        </header>
        {!clue && !message && <p className="hu-quiet">Opening…</p>}
        {!clue && message && <p role="alert">{message}</p>}
        {clue && <h2 id={`${id}-title`}>{clue.title}</h2>}

        {clue?.needs && (
          <>
            <p>This one needs the first four pieces. You still have to solve {clue.needs.length === 1 ? 'clue' : 'clues'} {clue.needs.join(', ')}.</p>
            <Link className="hu-btn is-main" to="/hunt">See the clues</Link>
          </>
        )}

        {clue?.body && !found && (
          <>
            <p className="hu-story">{clue.story}</p>
            <ClueText text={clue.body} />
            {clue.hint && <details className="hu-hint"><summary>Show the hint</summary><p>{clue.hint}</p></details>}
            <form onSubmit={submit} noValidate>
              <label htmlFor={`${id}-answer`}>Your answer</label>
              <div className="hu-answer">
                <input ref={input} id={`${id}-answer`} value={answer} onChange={(e) => setAnswer(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={24} aria-describedby={`${id}-message`} />
                <button type="submit" className="hu-btn is-main" disabled={busy || waiting}>{waiting ? `Wait ${wait}s` : busy ? 'Checking…' : 'Check'}</button>
              </div>
              <p id={`${id}-message`} className="hu-message" role="status">{message}</p>
            </form>
            <p className="hu-quiet">{practice ? 'In the hunt, everyone gets different numbers and the hint opens a day later.' : `Your numbers are only yours, so a friend’s answer won’t work.${clue.hint ? '' : ` A hint opens on ${huntTime(clue.hintAt)}.`}`}</p>
          </>
        )}

        {found && (
          <div className="hu-found" role="status">
            <b className="hu-piece">{found.piece}</b>
            <p>{found.after}</p>
            {practice
              ? <button type="button" className="hu-btn is-main" onClick={() => dialog.current.close()}>Back to the hunt</button>
              : <Link className="hu-btn is-main" to="/hunt" onClick={() => dialog.current.close()}>{found.finished ? 'See the restored commit' : 'See your pieces'}</Link>}
          </div>
        )}
      </div>
    </dialog>
  );
}
