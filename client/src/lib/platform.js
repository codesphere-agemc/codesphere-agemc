import { Capacitor } from '@capacitor/core';
import { SITE_URL } from './seo';

// The public website (one setting, in lib/seo.js). Inside the Android app the
// page itself lives at https://localhost, so links people share, and media the
// app streams, use this.
export { SITE_URL };

// True only inside the Android app.
export const isApp = () => Capacitor.isNativePlatform();

// Opens the app's security settings (mobile/SecuritySettings.jsx).
export const APP_SECURITY_EVENT = 'codesphere:app-security';

// Where links to this site should point: the website, even from the app.
export const siteOrigin = () => (isApp() ? SITE_URL : window.location.origin);

// Big media (videos, music) is not packed into the app; stream it from the site.
export const mediaUrl = (path) => (isApp() && typeof path === 'string' && path.startsWith('/') ? `${SITE_URL}${path}` : path);
