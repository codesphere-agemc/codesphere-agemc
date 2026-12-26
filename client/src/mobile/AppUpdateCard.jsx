import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { apiRequest } from '../lib/api';
import { applyUpdate, onUpdateReady } from './liveUpdate';

const LATER_KEY = 'codesphere_app_update_later';
const LATER_MS = 3 * 24 * 60 * 60 * 1000; // ask again after 3 days

// Pages where a reload could lose work: tests, code and forms.
const BUSY_PAGE = /^\/(aptitude\/(exam|practice|daily)|playground|reverse-coding\/|projects\/(challenges|guided)\/|admin|host\/|login|register|reset-password|contact)|\/(new|edit)$/;

// "Update ready": a newer website build is downloaded (liveUpdate.js). Update
// switches to it at once; Later leaves it for the next start.
function WebUpdateCard() {
  const { pathname } = useLocation();
  const [update, setUpdate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => onUpdateReady((next) => {
    setFailed(false);
    setUpdate(next);
  }), []);

  if (!update || BUSY_PAGE.test(pathname)) return null;

  const apply = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await applyUpdate(update.id);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cs-update" role="dialog" aria-labelledby="cs-web-update-title">
      <h2 id="cs-web-update-title"><i className="bi bi-arrow-up-circle-fill" aria-hidden="true" /> Update ready</h2>
      <p>{failed ? "The update didn't start. Close the app and open it again to finish." : 'The latest CodeSphere changes are downloaded. Updating takes a few seconds.'}</p>
      <div className="cs-update-actions">
        <button type="button" className="cs-update-later" disabled={busy} onClick={() => setUpdate(null)}>Later</button>
        <button type="button" className="cs-update-go" disabled={busy} onClick={apply}>
          <i className="bi bi-arrow-repeat" aria-hidden="true" /> {busy ? 'Updating…' : 'Update now'}
        </button>
      </div>
    </div>
  );
}

// "Update available": a newer APK is out (GET /api/app/android). Update opens
// the APK link in a browser tab; Android's installer takes over from there.
// Below minVersionCode the update is required and can't be put off.
// It goes before a website update, so only one card shows at a time.
export default function AppUpdateCard() {
  const [release, setRelease] = useState(null);
  const [required, setRequired] = useState(false);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const [info, latest] = await Promise.all([App.getInfo(), apiRequest('/app/android')]);
        const mine = Number(info.build);
        if (!alive || !latest?.versionCode || !latest.apkUrl || latest.versionCode <= mine) return;
        const mustUpdate = mine < Number(latest.minVersionCode || 0);
        if (!mustUpdate) {
          const later = JSON.parse(localStorage.getItem(LATER_KEY) || 'null');
          if (later && later.versionCode === latest.versionCode && Date.now() - later.at < LATER_MS) return;
        }
        setRequired(mustUpdate);
        setRelease(latest);
      } catch {
        // Offline or server asleep: try again next time.
      }
    };
    check();
    const handle = App.addListener('resume', check);
    return () => {
      alive = false;
      handle.then((h) => h.remove());
    };
  }, []);

  if (!release) return <WebUpdateCard />;

  const later = () => {
    localStorage.setItem(LATER_KEY, JSON.stringify({ versionCode: release.versionCode, at: Date.now() }));
    setRelease(null);
  };

  return (
    <div className={`cs-update ${required ? 'is-required' : ''}`} role="dialog" aria-labelledby="cs-update-title">
      <h2 id="cs-update-title"><i className="bi bi-arrow-up-circle-fill" aria-hidden="true" /> Update available</h2>
      <p>
        CodeSphere {release.versionName} is ready{release.sizeMb ? ` (${release.sizeMb} MB)` : ''}.
        {required ? ' This version is needed to keep using the app.' : ''}
      </p>
      {release.notes && <p className="cs-update-notes">{release.notes}</p>}
      <div className="cs-update-actions">
        {!required && <button type="button" className="cs-update-later" onClick={later}>Later</button>}
        <button type="button" className="cs-update-go" onClick={() => Browser.open({ url: release.apkUrl }).catch(() => {})}>
          <i className="bi bi-download" aria-hidden="true" /> Update
        </button>
      </div>
    </div>
  );
}
