import { useEffect, useState } from 'react';
import AdminSnow from '../components/AdminSnow';
import Navbar from '../components/Navbar';
import { apiRequest } from '../lib/api';
import { VERSIONS } from '../lib/theme';
import { useTheme } from '../context/ThemeContext';
import '../css/SiteVersions.css';
import '../css/Launch2027.css';

// Admin: which site versions everyone can switch to from the navbar, and which
// one first-time visitors see. Admins can always use every version.
export default function AdminSiteVersions() {
  const { version: viewing, setVersion, applyConfig } = useTheme();
  const [config, setConfig] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', error: false });

  useEffect(() => {
    apiRequest('/site/themes')
      .then((data) => {
        setConfig(data);
        applyConfig(data);
      })
      .catch((e) => setMsg({ text: e.message, error: true }));
  }, [applyConfig]);

  const save = async (next, done) => {
    setSaving(true);
    setMsg({ text: '', error: false });
    try {
      const saved = await apiRequest('/site/themes', { method: 'PUT', body: JSON.stringify(next) });
      setConfig(saved);
      applyConfig(saved); // The navbar switch follows straight away.
      setMsg({ text: done, error: false });
    } catch (e) {
      setMsg({ text: e.message, error: true });
    } finally {
      setSaving(false);
    }
  };

  const toggle = (v) => {
    const on = !config.active.includes(v.id);
    const active = on ? [...config.active, v.id] : config.active.filter((id) => id !== v.id);
    // Turning off the first-visit default: the server moves it to the first active version.
    const defaultVersion = active.includes(config.defaultVersion) ? config.defaultVersion : undefined;
    save({ active, defaultVersion }, on ? `${v.label} is now live for everyone.` : `${v.label} is now admins only.`);
  };

  const makeDefault = (v) => save({ active: config.active, defaultVersion: v.id }, `First-time visitors now see ${v.label}.`);

  const activeCount = config?.active.length || 0;

  return (
    <>
      <Navbar />
      <main className="sv-page">
        <div className="container sv-body">
          <header className="sv-head">
            <h1><i className="bi bi-palette2" aria-hidden="true" /> Site versions</h1>
            <p className="sv-muted">
              Choose which looks members can switch to from the navbar. Versions that are off stay available to
              admins only, so you can preview them first.
            </p>
          </header>

          {msg.text && <p className={`sv-msg ${msg.error ? 'is-error' : ''}`} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
          {!config && !msg.error && <p className="sv-muted">Loading…</p>}

          {config && (
            <ul className="sv-list">
              {VERSIONS.map((v) => {
                const live = config.active.includes(v.id);
                const isDefault = config.defaultVersion === v.id;
                const lastOne = live && activeCount === 1;
                const switchId = `sv-switch-${v.id}`;
                return (
                  <li key={v.id} className={`sv-card ${live ? 'is-live' : ''}`}>
                    <span className={`sv-icon sv-icon-${v.id}`} aria-hidden="true"><i className={`bi ${v.icon}`} /></span>

                    <div className="sv-main">
                      <div className="sv-title">
                        <h2>{v.label}</h2>
                        <span className={`sv-pill ${live ? 'on' : ''}`}>{live ? 'Live for everyone' : 'Admins only'}</span>
                        {isDefault && <span className="sv-pill sv-pill-default">First-visit default</span>}
                        {viewing === v.id && <span className="sv-pill sv-pill-viewing">You&rsquo;re viewing this</span>}
                      </div>
                      <p className="sv-muted">{v.description}</p>
                      <div className="sv-actions">
                        <button type="button" className="sv-btn" onClick={() => setVersion(v.id)} disabled={viewing === v.id}>
                          <i className="bi bi-eye" aria-hidden="true" /> Preview
                        </button>
                        <button
                          type="button"
                          className="sv-btn"
                          onClick={() => makeDefault(v)}
                          disabled={saving || !live || isDefault}
                          title={live ? undefined : 'Turn this version on first'}
                        >
                          <i className="bi bi-star" aria-hidden="true" /> Make first-visit default
                        </button>
                      </div>
                    </div>

                    <div className="sv-toggle">
                      <label htmlFor={switchId}>{live ? 'Active' : 'Inactive'}</label>
                      <input
                        id={switchId}
                        type="checkbox"
                        role="switch"
                        className="sv-switch"
                        checked={live}
                        onChange={() => toggle(v)}
                        disabled={saving || lastOne}
                        aria-describedby={lastOne ? `${switchId}-hint` : undefined}
                      />
                      {lastOne && <small id={`${switchId}-hint`} className="sv-muted">At least one version stays active.</small>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="sv-muted sv-foot">
            Members who picked a version that you turn off move to the first-visit default the next time the page
            loads or they come back to the tab. If only one version is active, the navbar switch is hidden.
          </p>

          <AdminSnow />
        </div>
      </main>
    </>
  );
}
