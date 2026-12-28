import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { isApp } from '../lib/platform';
import { APP_COMING_SOON } from '../lib/appStatus';
import { apiRequest } from '../lib/api';
import '../css/GetApp.css';

const KEY = 'codesphere_getapp_dismissed';
const HIDE_FOR_MS = 30 * 24 * 60 * 60 * 1000; // 30 days after "x"
// Not over editors, exams and the download page itself.
const SKIP = /^\/(p\/|app|2026|2027|hunt|capsule|certificate|playground|aptitude\/(exam|practice|daily)|reverse-coding\/|admin)/;

// "Get the CodeSphere app" for Android phones in a browser, once a release exists.
export default function GetAppBanner() {
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (APP_COMING_SOON || isApp() || !/Android/i.test(navigator.userAgent)) return undefined;
    const dismissed = Number(localStorage.getItem(KEY) || 0);
    if (Date.now() - dismissed < HIDE_FOR_MS) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      apiRequest('/app/android').then((r) => { if (alive && r?.versionCode) setShow(true); }).catch(() => {});
    }, 4000);
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  if (!show || SKIP.test(pathname)) return null;

  const dismiss = () => {
    localStorage.setItem(KEY, String(Date.now()));
    setShow(false);
  };

  return (
    <div className="getapp-banner" role="complementary" aria-label="Get the CodeSphere app">
      <img src="/favicon.png" alt="" />
      <div className="getapp-banner-text">
        <b>Get the CodeSphere app</b>
        <span>Light, auto-updating, with notifications</span>
      </div>
      <Link to="/app">Get</Link>
      <button type="button" onClick={dismiss} aria-label="Not now"><i className="bi bi-x-lg" aria-hidden="true" /></button>
    </div>
  );
}
