import { useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { apiRequest } from '../lib/api';

const LATER_KEY = 'codesphere_app_update_later';
const LATER_MS = 3 * 24 * 60 * 60 * 1000; // ask again after 3 days

// "Update available": a newer APK is out (GET /api/app/android). Update opens
// the APK link in a browser tab; Android's installer takes over from there.
// Below minVersionCode the update is required and can't be put off.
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

  if (!release) return null;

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
