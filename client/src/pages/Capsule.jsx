import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import InlandLetter from '../components/InlandLetter';
import WishSky, { FarLanterns } from '../components/WishSky';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { seen } from '../lib/seen';
import { useSeo } from '../lib/seo';
import '../css/Hunt.css';
import '../css/Capsule.css';

const REFRESH_MS = 60 * 1000;
const FEW = 24;
const day = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
const number = (n) => n.toLocaleString('en-IN');
const send = (method, path, body) => apiRequest(`/capsule${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) });

// A letter half written survives a reload, in this tab only.
const drafts = {
  key: (id) => `codesphere_letter_${id}`,
  read: (id) => { try { return sessionStorage.getItem(drafts.key(id)) || ''; } catch { return ''; } },
  keep: (id, text) => { try { if (text) sessionStorage.setItem(drafts.key(id), text); else sessionStorage.removeItem(drafts.key(id)); } catch { /* The page still has it. */ } },
};

// The wish is written on the lantern itself.
function WishDialog({ max, name, onClose, onSent }) {
  const dialog = useRef(null);
  const field = useRef(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current.showModal(); field.current.focus(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim()) { setError('Write your wish first.'); return; }
    setBusy(true);
    setError('');
    try {
      onSent(await send('POST', '/wish', { text }));
    } catch (problem) {
      setError(problem.message);
      setBusy(false);
    }
  };
  return (
    <dialog ref={dialog} className="hu-dialog cp-dialog" aria-labelledby="cp-wish-title" onClose={onClose}>
      <form onSubmit={submit}>
        <button type="button" className="hu-close" onClick={() => dialog.current.close()} aria-label="Close"><i className="bi bi-x-lg" aria-hidden="true" /></button>
        <h2 id="cp-wish-title"><label htmlFor="cp-wish">Your wish for 2027</label></h2>
        <div className="cp-lantern is-writing">
          <textarea
            id="cp-wish" ref={field} value={text} maxLength={max} rows={4} enterKeyHint="send" placeholder="Write it here" aria-describedby="cp-wish-note"
            onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }}
          />
          <span className="cp-lantern-name">{name}</span>
        </div>
        <p id="cp-wish-note" className="hu-quiet">{max - text.length} characters left. Everyone can read it, with your first name.</p>
        <p className="hu-message" role="alert">{error}</p>
        <button type="submit" className="hu-btn is-main" disabled={busy}>{busy ? 'Letting go…' : 'Let it go'}</button>
      </form>
    </dialog>
  );
}

function LetterForm({ userId, max, opensAt, onSealed }) {
  const [text, setText] = useState(() => drafts.read(userId));
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const area = useRef(null);

  // The paper grows with the letter.
  useEffect(() => {
    const el = area.current;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const write = (value) => { setText(value); setSure(false); drafts.keep(userId, value); };
  const seal = async () => {
    setBusy(true);
    setError('');
    try {
      const mine = await send('POST', '/letter', { text });
      drafts.keep(userId, '');
      onSealed(mine);
    } catch (problem) {
      setError(problem.message);
      setBusy(false);
    }
  };
  return (
    <div className="cp-writing">
      <div className="cp-paper">
        <label htmlFor="cp-letter">To me, on {day(opensAt)}</label>
        <textarea id="cp-letter" ref={area} value={text} maxLength={max} rows={10} disabled={busy} onChange={(e) => write(e.target.value)} placeholder="What are you building right now? What worries you? What should be different when you read this?" />
      </div>
      {text.length > max - 500 && <p className="hu-quiet">{number(max - text.length)} characters left</p>}
      {error && <p className="cp-error" role="alert">{error}</p>}
      {sure ? (
        <div className="cp-sure" role="group" aria-label="Seal the letter?">
          <p>After this nobody can open it before {day(opensAt)}, not even you.</p>
          <div className="hu-actions">
            <button type="button" className="hu-btn is-main" disabled={busy} autoFocus onClick={seal}>{busy ? 'Sealing…' : 'Seal it'}</button>
            <button type="button" className="hu-btn" disabled={busy} onClick={() => { setSure(false); area.current.focus(); }}>Keep writing</button>
          </div>
        </div>
      ) : (
        <button type="button" className="hu-btn is-main" disabled={!text.trim()} onClick={() => setSure(true)}>Seal the letter</button>
      )}
    </div>
  );
}

// Ask once more before something that can't be undone.
function Discard({ label, question, yes, onYes }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!asking) return <button type="button" className="cp-link" onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div className="cp-sure" role="group" aria-label={question}>
      <p>{question}</p>
      <div className="hu-actions">
        <button type="button" className="hu-btn" disabled={busy} onClick={() => { setBusy(true); onYes().catch((e) => { setError(e.message); setBusy(false); }); }}>{yes}</button>
        <button type="button" className="hu-btn" disabled={busy} autoFocus onClick={() => setAsking(false)}>Keep it</button>
      </div>
      {error && <p className="cp-error" role="alert">{error}</p>}
    </div>
  );
}

function LetterSection({ data, user, fresh, onSealed, onDiscard }) {
  const { mine, writing, opensAt, closesAt, now, letterMax } = data;
  const letter = mine?.letter;
  const [copied, setCopied] = useState(false);
  const left = Math.ceil((opensAt - now) / 86400000);
  if (!letter && !writing) return null;

  if (letter?.text !== undefined) {
    return (
      <section className="cp-letter" aria-labelledby="cp-letter-title">
        <div className="cp-letter-words">
          <h2 id="cp-letter-title">Your letter is open</h2>
          <p>You sealed it on {day(letter.sealedAt)}. This is who you were.</p>
          <div className="hu-actions">
            <button type="button" className="hu-btn" onClick={() => navigator.clipboard.writeText(letter.text).then(() => setCopied(true)).catch(() => {})}>Copy the letter</button>
            <span role="status">{copied ? 'Copied.' : ''}</span>
          </div>
        </div>
        <div className="cp-paper is-open"><p className="cp-dear">To me, on {day(opensAt)}</p><p className="cp-text">{letter.text}</p></div>
      </section>
    );
  }
  if (letter) {
    return (
      <section className="cp-letter" aria-labelledby="cp-letter-title">
        <div className="cp-letter-words">
          <h2 id="cp-letter-title" tabIndex={-1}>Your letter is sealed</h2>
          <p>It opens in {number(left)} {left === 1 ? 'day' : 'days'}, on {day(opensAt)}. We’ll send you a notification and an email then.</p>
          <Discard
            label="Throw this letter away" yes="Throw it away" onYes={onDiscard}
            question={writing ? 'It can’t be brought back. You can write another until 6 January.' : 'It can’t be brought back, and writing has closed.'}
          />
        </div>
        <InlandLetter name={mine.name} sealedAt={letter.sealedAt} opensAt={opensAt} fresh={fresh} />
      </section>
    );
  }
  return (
    <section className="cp-letter" aria-labelledby="cp-letter-title">
      <div className="cp-letter-words">
        <h2 id="cp-letter-title">Write to yourself</h2>
        <p>A private letter, locked until {day(opensAt)}. Nobody can read it on the site before then: not other members, not admins, not even you.</p>
        <p className="hu-quiet">You can write until {day(closesAt - 1)}.</p>
        {!user && <div className="hu-actions"><Link className="hu-btn is-main" to="/login">Sign in to write</Link><Link className="hu-btn" to="/register">Join</Link></div>}
        {user && !mine && <p>Sign in with a member account to write one.</p>}
      </div>
      {mine
        ? <LetterForm userId={user._id || user.id} max={letterMax} opensAt={opensAt} onSealed={onSealed} />
        : <InlandLetter name="You" sealedAt={now} opensAt={opensAt} />}
    </section>
  );
}

// /capsule: wishes for 2027 as lanterns over the campus, and a letter to
// yourself that stays locked until 31 December 2027.
export default function Capsule() {
  useSeo({ title: 'Wishes for 2027', path: '/capsule', description: 'Send a wish for 2027 over the campus, and write yourself a letter that opens on 31 December 2027.', noindex: true });
  const { user, token } = useAuth();
  const [loaded, setLoaded] = useState(null); // { token, data } or { token, error }
  const [writingWish, setWritingWish] = useState(false);
  const [launched, setLaunched] = useState(null);
  const [fresh, setFresh] = useState(false);
  const [paused, setPaused] = useState(false);
  const [all, setAll] = useState(false);

  const load = useCallback(() => apiRequest('/capsule')
    .then((data) => {
      setLoaded({ token, data });
      if (data.open) seen('capsule', true);
    })
    .catch((error) => setLoaded((old) => (old?.token === token && old.data ? old : { token, error: error.message }))), [token]);
  useEffect(() => { load(); }, [load]);

  const current = loaded?.token === token ? loaded : null;
  const data = current?.data;
  const live = Boolean(data?.open && data.writing);
  useEffect(() => {
    if (!live) return undefined;
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [live, load]);

  if (data && !data.open) return <Navigate to="/" replace />;

  const update = (mine) => setLoaded((old) => ({ ...old, data: { ...old.data, mine } }));
  const wish = data?.mine?.wish;
  const wishSent = (mine) => {
    setWritingWish(false);
    setLaunched(mine.wish);
    setPaused(false);
    setLoaded((old) => ({ ...old, data: { ...old.data, mine, total: old.data.total + 1, wishes: [mine.wish, ...old.data.wishes] } }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const wishBack = async () => {
    const mine = await send('DELETE', '/wish');
    setLaunched(null);
    setLoaded((old) => ({ ...old, data: { ...old.data, mine, total: Math.max(0, old.data.total - 1), wishes: old.data.wishes.filter((w) => w.id !== wish.id) } }));
  };
  const list = data?.wishes || [];
  const shown = all ? list : list.slice(0, FEW);

  return (
    <main className="hu-page cp-page">
      <section className="cp-stage" aria-labelledby="cp-title">
        <div className="cp-campus" />
        <div className="cp-air">
          <FarLanterns count={data?.total || 0} paused={paused} />
          {data && <WishSky wishes={list.filter((w) => w.id !== launched?.id)} mineId={wish?.id} launched={launched} onLaunched={() => setLaunched(null)} paused={paused} />}
        </div>
        <header className="hu-top">
          <Link to="/"><i className="bi bi-arrow-left" aria-hidden="true" /> CodeSphere</Link>
          {data && !data.enabled && <span className="hu-quiet">Preview: only admins see this</span>}
          {list.length > 0 && <button type="button" className="hu-btn cp-pause" aria-pressed={paused} onClick={() => setPaused((p) => !p)}><i className={`bi ${paused ? 'bi-play-fill' : 'bi-pause-fill'}`} aria-hidden="true" /> {paused ? 'Play' : 'Pause'}</button>}
        </header>
        <div className="cp-words">
          <h1 id="cp-title">Wishes for 2027</h1>
          {current?.error && <p role="alert">{current.error} <button type="button" className="hu-btn" onClick={load}>Try again</button></p>}
          {!current && <p role="status">Lighting the lanterns…</p>}
          {data && (
            <>
              <p>{data.total ? `${number(data.total)} ${data.total === 1 ? 'lantern' : 'lanterns'} over the campus${data.writing ? ' so far' : ''}.` : data.writing ? 'The sky is empty. The first lantern could be yours.' : 'The lanterns have flown.'}</p>
              {data.writing && !wish && (
                <div className="hu-actions">
                  {data.mine && <button type="button" className="hu-btn is-main" onClick={() => setWritingWish(true)}>Send a wish</button>}
                  {!user && <Link className="hu-btn is-main" to="/login">Sign in to send one</Link>}
                </div>
              )}
              {wish && !wish.removed && (
                <div className="cp-own">
                  <p>Yours: “{wish.text}”</p>
                  <Discard label="Take it back" yes="Take it back" question={data.writing ? 'Take your lantern down? You can send another until 6 January.' : 'Take your lantern down?'} onYes={wishBack} />
                </div>
              )}
              {wish?.removed && <p>An admin took your wish down. Contact the club if you think that’s a mistake.</p>}
            </>
          )}
        </div>
      </section>

      {data && (
        <div className="hu-body cp-body">
          <LetterSection
            data={data} user={user} fresh={fresh}
            onSealed={(mine) => { update(mine); setFresh(true); }}
            onDiscard={async () => { update(await send('DELETE', '/letter')); setFresh(false); }}
          />
          {list.length > 0 && (
            <section aria-labelledby="cp-all">
              <h2 id="cp-all">Every wish</h2>
              <ul className="cp-list">
                {shown.map((w) => <li key={w.id}>{w.text} <span>{w.name}</span></li>)}
              </ul>
              {list.length > shown.length && <button type="button" className="hu-btn" onClick={() => setAll(true)}>Show all {number(list.length)}</button>}
            </section>
          )}
        </div>
      )}
      {writingWish && <WishDialog max={data.wishMax} name={data.mine.lantern} onClose={() => setWritingWish(false)} onSent={wishSent} />}
    </main>
  );
}
