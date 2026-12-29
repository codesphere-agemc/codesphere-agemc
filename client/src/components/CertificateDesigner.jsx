import { useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { drawEventCertificate, eventKind, HEADING, LAYOUTS, PARTICIPANT, PLAIN } from '../lib/eventCertificate';
import { smallPicture } from '../lib/smallPicture';
import '../css/CertificateDesigner.css';

const COLOURS = [['#f05a36', 'Orange'], ['#1f5fd0', 'Blue'], ['#0a7d5a', 'Green'], ['#7a3fc4', 'Purple'], ['#d9a514', 'Gold'], ['#12233a', 'Navy']];
const MAX_SIGNATURES = 3;

function PictureField({ label, value, onChange, onError }) {
  const pick = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      onChange(await smallPicture(file));
    } catch (error) {
      onError(error.message);
    }
  };
  return (
    <div className="cd-picture">
      {value && <img src={value} alt={label} />}
      <label className="sv-btn">
        {value ? 'Change' : 'Add picture'}
        <input type="file" accept="image/png,image/webp,image/jpeg" onChange={pick} aria-label={`${label} picture`} />
      </label>
      {value && <button type="button" className="sv-btn" onClick={() => onChange('')} aria-label={`Remove ${label.toLowerCase()}`}>Remove</button>}
    </div>
  );
}

// Admin: how this program's certificates look and read, with a live preview.
export default function CertificateDesigner({ base, data, onChange }) {
  const saved = useMemo(() => ({ ...PLAIN, ...data.design }), [data.design]);
  const [design, setDesign] = useState(saved);
  const [award, setAward] = useState(data.example.award);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', error: false });
  const canvas = useRef(null);
  const changed = JSON.stringify(design) !== JSON.stringify(saved);

  const set = (more) => { setDesign((d) => ({ ...d, ...more })); setMsg({ text: '', error: false }); };
  const setSignature = (i, more) => set({ signatures: design.signatures.map((s, n) => (n === i ? { ...s, ...more } : s)) });
  const fail = (text) => setMsg({ text, error: true });

  useEffect(() => {
    const wait = setTimeout(() => {
      drawEventCertificate(canvas.current, { ...data.event, ...data.example, source: data.source, award, team: award ? data.example.team : '', sample: true, design });
    }, 120);
    return () => clearTimeout(wait);
  }, [design, award, data.event, data.example, data.source]);

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const next = await apiRequest(`${base}/certificates/design`, { method: 'PUT', body: JSON.stringify(design) });
      setDesign({ ...PLAIN, ...next.design });
      onChange(next);
      setMsg({ text: data.certificates.length ? 'Design saved. Certificates already issued show it too.' : 'Design saved.', error: false });
    } catch (e) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="aea-part" aria-labelledby="cd-title">
      <h2 id="cd-title">Design</h2>
      {data.previousDesign && !changed && (
        <p className="sv-muted cd-last">
          No design saved for this program yet.
          <button type="button" className="sv-btn" onClick={() => set(data.previousDesign)}>Start from the last one you saved</button>
        </p>
      )}
      <div className="cd-preview">
        <canvas ref={canvas} width={1754} height={1240} role="img" aria-label="Preview of the certificate" />
        <label>
          Preview for
          <select value={award} onChange={(e) => setAward(e.target.value)}>
            {[...new Set([data.example.award, 'Winner', 'Runner-up', PARTICIPANT, ''])].map((a) => <option key={a} value={a}>{a || 'Someone who attended'}</option>)}
          </select>
        </label>
      </div>

      <form className="cd-form" onSubmit={save}>
        <fieldset className="cd-styles">
          <legend>Style</legend>
          {LAYOUTS.map((l) => (
            <label key={l.id} className={design.layout === l.id ? 'is-on' : ''}>
              <input type="radio" name="layout" checked={design.layout === l.id} onChange={() => set({ layout: l.id })} />
              <strong>{l.label}</strong>
              <span className="sv-muted">{l.hint}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="cd-colours">
          <legend>Colour</legend>
          {COLOURS.map(([hex, name]) => (
            <button key={hex} type="button" style={{ background: hex }} aria-label={name} title={name} aria-pressed={design.accent === hex} onClick={() => set({ accent: hex })} />
          ))}
          <label>Your own <input type="color" value={design.accent} onChange={(e) => set({ accent: e.target.value })} /></label>
        </fieldset>

        <label>Opening line<input value={design.heading} maxLength={60} placeholder={HEADING} onChange={(e) => set({ heading: e.target.value })} /></label>
        <label>Program name<input value={design.title} maxLength={120} placeholder={data.event.title} onChange={(e) => set({ title: e.target.value })} /></label>
        <label className="is-wide">
          About the program
          <input value={design.text} maxLength={220} placeholder={eventKind(data.event)} onChange={(e) => set({ text: e.target.value })} />
          <small className="sv-muted">For example: A six-week web development bootcamp with weekly projects. The date is added for you.</small>
        </label>

        <div className="is-wide cd-group">
          <h3>Partner or sponsor logo</h3>
          <PictureField label="Logo" value={design.logo} onChange={(logo) => set({ logo })} onError={fail} />
        </div>

        <div className="is-wide cd-group">
          <h3>Signatures</h3>
          <p className="sv-muted">Use a signature only with that person’s permission. A PNG with a clear background looks best. Without a picture there is a line to sign by hand.</p>
          {design.signatures.map((s, i) => (
            <div key={i} className="cd-signature">
              <label>Name<input value={s.name} maxLength={60} required onChange={(e) => setSignature(i, { name: e.target.value })} /></label>
              <label>Role<input value={s.role} maxLength={80} placeholder="Principal" onChange={(e) => setSignature(i, { role: e.target.value })} /></label>
              <PictureField label="Signature" value={s.image} onChange={(image) => setSignature(i, { image })} onError={fail} />
              <button type="button" className="sv-btn" onClick={() => set({ signatures: design.signatures.filter((_, n) => n !== i) })}>Remove person</button>
            </div>
          ))}
          {design.signatures.length < MAX_SIGNATURES && <button type="button" className="sv-btn" onClick={() => set({ signatures: [...design.signatures, { name: '', role: '', image: '' }] })}>Add a person</button>}
        </div>

        <div className="is-wide cd-save">
          <button type="submit" className="aea-main" disabled={busy || !changed}>{busy ? 'Saving…' : 'Save design'}</button>
          {changed && !busy && <button type="button" className="sv-btn" onClick={() => set(saved)}>Undo changes</button>}
          {changed && <span className="sv-muted">Not saved yet</span>}
        </div>
      </form>
      {msg.text && <p className={`sv-msg ${msg.error ? 'is-error' : ''}`} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
    </section>
  );
}
