import { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { apiRequest } from '../lib/api';
import { isApp } from '../lib/platform';
import { APP_COMING_SOON } from '../lib/appStatus';
import { useSeo } from '../lib/seo';
import '../css/GetApp.css';

const STEPS = [
  { icon: 'bi-download', title: 'Download', text: 'Tap "Download for Android". Chrome may say the file can be harmful: tap Download anyway. It is the official CodeSphere app.' },
  { icon: 'bi-folder2-open', title: 'Open the file', text: 'Open CodeSphere.apk from the notification or your Downloads.' },
  { icon: 'bi-shield-check', title: 'Allow this source', text: 'The first time, Android asks to allow installs from Chrome (or Files). Turn it on, then go back.' },
  { icon: 'bi-check2-circle', title: 'Install and sign in', text: 'Tap Install, open CodeSphere and sign in with your usual account.' },
];

const formatDate = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// /app: download the Android app (APK from GitHub Releases) and how to install it,
// or a "Coming soon" page until launch (lib/appStatus.js).
export default function GetApp() {
  const [release, setRelease] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | none | error
  const inApp = isApp();
  const soon = APP_COMING_SOON && !inApp;

  useSeo({
    title: APP_COMING_SOON ? 'CodeSphere Android App: Coming Soon' : 'CodeSphere Android App',
    description: APP_COMING_SOON
      ? 'The CodeSphere Android app is coming soon: coding practice, aptitude, events, the leaderboard and phone notifications, with automatic updates.'
      : 'Download the CodeSphere Android app: coding practice, aptitude, events, the leaderboard and phone notifications, with automatic updates.',
    path: '/app',
  });

  useEffect(() => {
    if (soon) return undefined;
    let alive = true;
    apiRequest('/app/android')
      .then((r) => { if (alive) { setRelease(r); setState('ready'); } })
      .catch((e) => { if (alive) setState(/not been released/i.test(e.message) ? 'none' : 'error'); });
    return () => { alive = false; };
  }, [soon]);

  return (
    <>
      <Navbar />
      <main className="getapp">
        <section className="getapp-hero" data-nav-tone="dark">
          <div className="container getapp-hero-inner">
            <div className="getapp-copy">
              <span className="getapp-eyebrow"><i className="bi bi-android2" aria-hidden="true" /> Android app</span>
              {soon && <span className="getapp-soon"><i className="bi bi-hourglass-split" aria-hidden="true" /> Coming soon</span>}
              <h1>CodeSphere in your pocket</h1>
              <p>Everything on the website, in a light app: daily bugs, aptitude, the half-year race, events and the forum, with phone notifications so you never miss an update.</p>

              {inApp ? (
                <p className="getapp-note"><i className="bi bi-check-circle-fill" aria-hidden="true" /> You&apos;re using the app. It updates itself; you&apos;ll see &quot;Update available&quot; when a new version is out.</p>
              ) : soon ? (
                <p className="getapp-note"><i className="bi bi-tools" aria-hidden="true" /> We&apos;re putting the finishing touches on it. The download will be on this page when it&apos;s ready.</p>
              ) : state === 'ready' ? (
                <div className="getapp-actions">
                  <a className="btn btn-gold getapp-download" href={release.latestUrl} rel="noopener">
                    <i className="bi bi-download" aria-hidden="true" /> Download for Android
                  </a>
                  <span className="getapp-meta">
                    Version {release.versionName}{release.sizeMb ? ` · ${release.sizeMb} MB` : ''}{release.publishedAt ? ` · ${formatDate(release.publishedAt)}` : ''} · Android 8 or newer
                  </span>
                </div>
              ) : state === 'loading' ? (
                <div className="getapp-actions" aria-busy="true"><span className="getapp-meta">Checking the latest version…</span></div>
              ) : state === 'none' ? (
                <p className="getapp-note"><i className="bi bi-hourglass-split" aria-hidden="true" /> The app is almost ready. Check back soon!</p>
              ) : (
                <p className="getapp-note">Couldn&apos;t load the download right now. Please try again in a minute.</p>
              )}
            </div>
            <ul className="getapp-perks">
              <li><i className="bi bi-bell" aria-hidden="true" /><b>Phone notifications</b><span>Events, race updates and replies</span></li>
              <li><i className="bi bi-lightning-charge" aria-hidden="true" /><b>Always up to date</b><span>New features arrive without reinstalling</span></li>
              <li><i className="bi bi-feather" aria-hidden="true" /><b>Light</b><span>A small download that is kind to your data</span></li>
            </ul>
          </div>
        </section>

        {!inApp && !soon && (
          <section className="container getapp-section">
            <h2>How to install</h2>
            <ol className="getapp-steps">
              {STEPS.map((step, i) => (
                <li key={step.title}>
                  <span className="getapp-step-num">{i + 1}</span>
                  <i className={`bi ${step.icon}`} aria-hidden="true" />
                  <b>{step.title}</b>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {state === 'ready' && release.notes && (
          <section className="container getapp-section">
            <h2>What&apos;s new in {release.versionName}</h2>
            <p className="getapp-notes">{release.notes}</p>
          </section>
        )}

        <section className="container getapp-section getapp-faq">
          <h2>Questions</h2>
          {soon && <details><summary>Can I use CodeSphere on my phone now?</summary><p>Yes. This website works on any phone: open it in your browser and sign in. Your account and progress will carry over to the app.</p></details>}
          <details><summary>{soon ? 'How will updates work?' : 'How do updates work?'}</summary><p>Most updates arrive inside the app automatically. When a bigger update needs a new APK, the app shows &quot;Update available&quot; and sends a notification; tap Update and install it over the old one. Your sign-in and progress stay.</p></details>
          {!soon && <details><summary>Why isn&apos;t it on the Play Store?</summary><p>Not yet. The APK on this page is the official build, signed by CodeSphere and published from our GitHub repository.</p></details>}
          <details><summary>I have an iPhone</summary><p>The app is Android only for now. On iPhone, open this website in Safari, tap Share, then &quot;Add to Home Screen&quot;.</p></details>
        </section>
      </main>
      <Footer />
    </>
  );
}
