import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { seasonCountdown } from '../lib/season';
import '../css/ShareAndPush.css';
import '../css/SeasonRace.css';

const when = (date) => new Date(date).toLocaleString('en-IN', {
  day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
});

// Admin home: "Send race update". Emails the half-year race announcement to
// every member with race emails on, only after the admin presses OK.
export default function AdminRaceAnnounce() {
  const [info, setInfo] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [notify, setNotify] = useState(true);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState({ text: '', tone: '' });
  const openerRef = useRef(null);

  const load = useCallback(() => apiRequest('/leaderboard/season/announce')
    .then((r) => { setInfo(r); setLoadError(''); return r; })
    .catch((e) => { setLoadError(e.message || 'Could not load the race update details.'); return null; }), []);

  useEffect(() => { load(); }, [load]);

  const close = useCallback(() => {
    if (busy) return;
    setOpen(false);
    openerRef.current?.focus();
  }, [busy]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  const start = async () => {
    const fresh = (await load()) || info;
    setSubject(fresh?.draft?.subject || '');
    setMessage(fresh?.draft?.message || '');
    setNotify(true);
    setPreview('');
    setResult({ text: '', tone: '' });
    setOpen(true);
  };

  const showPreview = async () => {
    setBusy('preview');
    setResult({ text: '', tone: '' });
    try {
      const r = await apiRequest('/leaderboard/season/announce/preview', { method: 'POST', body: JSON.stringify({ subject, message }) });
      setPreview(r.html);
    } catch (e) {
      setResult({ text: e.message, tone: 'error' });
    } finally {
      setBusy('');
    }
  };

  const send = async (e) => {
    e.preventDefault();
    setBusy('send');
    setResult({ text: '', tone: '' });
    try {
      const r = await apiRequest('/leaderboard/season/announce', {
        method: 'POST',
        body: JSON.stringify({ subject, message, sendNotification: notify }),
      });
      setResult({ text: r.message, tone: 'ok' });
      load();
    } catch (err) {
      setResult({ text: err.message, tone: 'error' });
    } finally {
      setBusy('');
    }
  };

  if (loadError && !info) {
    return <div className="ara-card" role="alert"><p className="push-error">{loadError}</p></div>;
  }
  if (!info) return <div className="ara-card ara-loading" aria-busy="true" />;

  const { season, audience, lastSent, cooldownMs, emailConfigured } = info;
  const waiting = cooldownMs > 0;
  const people = `${audience} member${audience === 1 ? '' : 's'}`;

  return (
    <>
      <article className="ara-card">
        <span className="ara-trophy" aria-hidden="true">🏆</span>
        <div className="ara-copy">
          <h3>Half-year race · {season.label}</h3>
          <p>
            <span className={`sr-board-count ${season.status === 'upcoming' ? 'is-soon' : 'is-live'}`}>{seasonCountdown(season)}</span>
            {' '}Race emails go to <b>{people}</b> (everyone who hasn&apos;t turned them off).
          </p>
          <p className="ara-last">
            {lastSent
              ? <>Last sent {when(lastSent.at)}{lastSent.by ? ` by ${lastSent.by}` : ''}: “{lastSent.subject}” to {lastSent.sent} of {lastSent.attempted}.</>
              : 'No race update sent yet. The winners email goes out by itself when a half ends.'}
          </p>
          {!emailConfigured && <p className="push-error">Email isn&apos;t set up on this server (Brevo keys are missing).</p>}
        </div>
        <button ref={openerRef} type="button" className="btn btn-gold ara-open" onClick={start} disabled={waiting || !emailConfigured}>
          <i className="bi bi-send" aria-hidden="true" />{' '}
          {waiting ? `Sent. Wait ${Math.ceil(cooldownMs / 60000)} min` : 'Send race update'}
        </button>
      </article>

      {open && (
        <div className="push-dialog" role="dialog" aria-modal="true" aria-labelledby="ara-title">
          <button type="button" className="push-backdrop" aria-label="Close" onClick={close} />
          <form className="push-panel ara-panel" onSubmit={send}>
            <h3 id="ara-title"><i className="bi bi-trophy" aria-hidden="true" /> Send race update</h3>
            <p className="push-muted">
              Goes to <b>{people}</b> with race emails on. Every email also shows the prizes, the dates,
              the GitHub 2× XP rule{season.status === 'live' ? ' and the current top 3' : ''}, with a “View the race” button.
            </p>
            <label>Subject
              <input value={subject} onChange={(e) => { setSubject(e.target.value); setPreview(''); }} maxLength={150} required />
            </label>
            <label>Message
              <textarea value={message} onChange={(e) => { setMessage(e.target.value); setPreview(''); }} rows={5} maxLength={2000} />
            </label>
            <label className="push-check">
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
              Also send an in-app notification to every member
            </label>

            {preview && (
              <iframe className="ara-preview" title="Email preview" srcDoc={preview} sandbox="" />
            )}

            {result.text && <p className={result.tone === 'ok' ? 'push-ok' : 'push-error'} role={result.tone === 'ok' ? 'status' : 'alert'}>{result.text}</p>}
            <div className="push-actions">
              <button type="button" className="push-cancel" onClick={close} disabled={Boolean(busy)}>{result.tone === 'ok' ? 'Close' : 'Cancel'}</button>
              {result.tone !== 'ok' && (
                <>
                  <button type="button" className="push-cancel" onClick={showPreview} disabled={Boolean(busy) || !subject.trim()}>
                    <i className="bi bi-eye" aria-hidden="true" /> {busy === 'preview' ? 'Loading…' : preview ? 'Refresh preview' : 'Preview'}
                  </button>
                  <button type="submit" className="push-send" disabled={Boolean(busy) || !subject.trim()}>
                    <i className="bi bi-send-fill" aria-hidden="true" /> {busy === 'send' ? 'Sending…' : 'OK, send now'}
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}
    </>
  );
}
