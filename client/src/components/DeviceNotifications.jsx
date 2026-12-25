import { useEffect, useState } from 'react';
import { pushStatus, sendTestPush, turnOffPush, turnOnPush } from '../lib/webPush';

// "Notifications on this device" row in the notification panel. Offered while
// off; once on, it moves into the panel's settings (gear button).
export default function DeviceNotifications({ settingsOpen }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    let cancelled = false;
    pushStatus().then((s) => { if (!cancelled) setStatus(s); });
    return () => { cancelled = true; };
  }, []);

  const run = async (action) => {
    setBusy(true);
    setNote('');
    try {
      await action();
    } catch (error) {
      setNote(error.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () => run(async () => {
    const next = await turnOnPush();
    setStatus(next);
    if (next === 'on') {
      await sendTestPush();
      setNote('Turned on. A test notification is on its way.');
    }
  });
  const turnOff = () => run(async () => {
    await turnOffPush();
    setStatus('off');
  });
  const test = () => run(async () => {
    await sendTestPush();
    setNote('Test notification sent.');
  });

  if (!status || status === 'unsupported') return null;
  if (status !== 'off' && !settingsOpen && !note) return null;

  return (
    <div className="notif-device">
      <div className="notif-device-row">
        <strong>Notifications on this device</strong>
        {status === 'off' && <button type="button" className="is-primary" onClick={turnOn} disabled={busy}>{busy ? 'Turning on…' : 'Turn on'}</button>}
        {status === 'on' && (
          <span>
            <button type="button" onClick={test} disabled={busy}>Send a test</button>
            <button type="button" onClick={turnOff} disabled={busy}>Turn off</button>
          </span>
        )}
      </div>
      {status === 'blocked' && <small>Notifications are blocked for this site. Allow them in your browser&apos;s site settings, then reload the page.</small>}
      {status === 'needs-home-screen' && <small>On iPhone and iPad: tap Share, then Add to Home Screen. Open CodeSphere from there and turn notifications on.</small>}
      {note && <small role="status">{note}</small>}
    </div>
  );
}
