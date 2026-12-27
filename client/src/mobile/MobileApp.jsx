import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { APP_SECURITY_EVENT, SITE_URL } from '../lib/platform';
import { useAuth } from '../context/AuthContext';
import { startPush } from './push';
import { holdUpdates, startLiveUpdates } from './liveUpdate';
import { getLock, lockForSession, startLock } from './appLock';
import { keepFingerprintFresh } from './fingerprint';
import AppUpdateCard from './AppUpdateCard';
import LockScreen from './LockScreen';
import SecuritySettings from './SecuritySettings';
import './mobile.css';

const SITE_HOST = new URL(SITE_URL).host;

// Website path for a link to the public site, or null for anything else.
function sitePath(href) {
  try {
    const url = new URL(href, window.location.href);
    if (url.host !== SITE_HOST) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

const isWebLink = (href) => /^https?:\/\//i.test(href || '');

// Only inside the Android app (loaded lazily from App.jsx): the native glue.
// Everything else is the normal website.
export default function MobileApp() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathRef = useRef(location.pathname);
  const [online, setOnline] = useState(true);
  const [toast, setToast] = useState('');
  const [securityOpen, setSecurityOpen] = useState(false);
  const closeSecurity = useCallback(() => setSecurityOpen(false), []);
  const exitArmedRef = useRef(0);
  const navigateRef = useRef(navigate);
  const { user, token } = useAuth();
  const memberId = String(user?._id || user?.id || '');

  useEffect(() => {
    pathRef.current = location.pathname;
    holdUpdates(location.pathname);
  }, [location.pathname]);
  // navigate is a new function on every page; effects that must not restart use this.
  useEffect(() => { navigateRef.current = navigate; }, [navigate]);

  // Start: confirm this build works, show the page, look for updates.
  useEffect(() => {
    let liveUpdates;
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    StatusBar.setBackgroundColor({ color: '#0a1628' }).catch(() => {});
    SplashScreen.hide({ fadeOutDuration: 200 }).catch(() => {});
    startLiveUpdates().then((handle) => { liveUpdates = handle; }).catch(() => {});
    return () => { liveUpdates?.remove(); };
  }, []);

  // App lock and fingerprint sign-in.
  useEffect(() => startLock(), []);
  useEffect(() => { lockForSession(Boolean(token)); }, [token]);
  useEffect(() => { keepFingerprintFresh(memberId, token).catch(() => {}); }, [memberId, token]);
  useEffect(() => {
    const open = () => setSecurityOpen(true);
    window.addEventListener(APP_SECURITY_EVENT, open);
    return () => window.removeEventListener(APP_SECURITY_EVENT, open);
  }, []);

  // Android back button: close an open dialog, else go back, else exit with a
  // second press on the home page.
  useEffect(() => {
    const handle = App.addListener('backButton', ({ canGoBack }) => {
      if (getLock().locked) { // back must not touch the pages behind the lock
        App.minimizeApp();
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"]')) {
        (document.activeElement || document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return;
      }
      if (pathRef.current !== '/') {
        if (canGoBack) navigate(-1);
        else navigate('/', { replace: true });
        return;
      }
      if (Date.now() - exitArmedRef.current < 2000) {
        App.exitApp();
        return;
      }
      exitArmedRef.current = Date.now();
      setToast('Press back again to exit');
      window.setTimeout(() => setToast(''), 2000);
    });
    return () => { handle.then((h) => h.remove()); };
  }, [navigate]);

  // Website links tapped elsewhere (WhatsApp, email…) open here.
  useEffect(() => {
    const handle = App.addListener('appUrlOpen', ({ url }) => {
      const path = sitePath(url);
      if (path) navigate(path);
    });
    return () => { handle.then((h) => h.remove()); };
  }, [navigate]);

  // Links: our site stays in the app; other websites open in a browser tab.
  useEffect(() => {
    const onClick = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) return;
      const anchor = event.target.closest?.('a[href]');
      if (!anchor || anchor.hasAttribute('download')) return;
      const href = anchor.href;
      if (!isWebLink(href) || new URL(href).origin === window.location.origin) return;
      event.preventDefault();
      const path = sitePath(href);
      if (path) navigate(path);
      else Browser.open({ url: href }).catch(() => {});
    };
    const nativeOpen = window.open;
    window.open = (url, target, features) => {
      const href = url ? new URL(url, window.location.href).href : '';
      if (isWebLink(href) && new URL(href).origin !== window.location.origin) {
        const path = sitePath(href);
        if (path) navigate(path);
        else Browser.open({ url: href }).catch(() => {});
        return null;
      }
      return nativeOpen.call(window, url, target, features);
    };
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.open = nativeOpen;
    };
  }, [navigate]);

  // Phone notifications once signed in, and again when the sign-in is renewed (asks for permission the first time).
  useEffect(() => {
    if (memberId) startPush(memberId, (link) => navigateRef.current(link)).catch(() => {});
  }, [memberId, token]);

  // Offline banner.
  useEffect(() => {
    Network.getStatus().then((s) => setOnline(s.connected)).catch(() => {});
    const handle = Network.addListener('networkStatusChange', (s) => setOnline(s.connected));
    return () => { handle.then((h) => h.remove()); };
  }, []);

  return (
    <>
      {!online && (
        <div className="cs-offline" role="status">
          <i className="bi bi-wifi-off" aria-hidden="true" />
          <span>You&apos;re offline. Some things won&apos;t load until you&apos;re back online.</span>
          <button type="button" onClick={() => window.location.reload()}>Retry</button>
        </div>
      )}
      {toast && <div className="cs-toast" role="status">{toast}</div>}
      <AppUpdateCard />
      {securityOpen && token && <SecuritySettings onClose={closeSecurity} />}
      <LockScreen />
    </>
  );
}
