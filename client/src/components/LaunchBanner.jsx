import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { getHunt } from '../lib/hunt';
import { seen } from '../lib/seen';
import { clockParts } from '../launch/timeline';
import '../css/Launch2027.css';

const DAY_S = 86400;
const HIDE_KEY = 'codesphere_launch_invite_hidden'; // for this visit

const hiddenOne = () => {
  try {
    return sessionStorage.getItem(HIDE_KEY);
  } catch {
    return null;
  }
};

// Home page: the way to the Lost Commit hunt (/hunt, once it has started), the
// 2026 changelog (/2026) and the time capsule (/capsule), each until they have
// opened it, and the New Year launch (/2027). Each shows only after an admin
// turns it on.
export default function LaunchBanner() {
  const { token } = useAuth();
  const [launch, setLaunch] = useState(null); // { at, endsAt, offset }
  const [hunt, setHunt] = useState(null);
  const [changelog, setChangelog] = useState(false);
  const [capsule, setCapsule] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [hidden, setHidden] = useState(hiddenOne);

  useEffect(() => {
    let alive = true;
    apiRequest('/launch').then((r) => {
      // Admins can open a launch that is still off, but the invitation waits for everyone.
      if (!alive || !r.open || !r.enabled) return;
      setNow(Date.now());
      setLaunch({ at: r.at, endsAt: r.endsAt, offset: r.now - Date.now() });
    }).catch(() => {});
    getHunt(token).then((r) => {
      if (!alive) return;
      setNow(Date.now());
      setHunt(r.open ? r : null);
    }).catch(() => {});
    if (!seen('changelog_2026')) apiRequest('/changelog/status').then((r) => { if (alive) setChangelog(r.enabled); }).catch(() => {});
    if (!seen('capsule')) apiRequest('/capsule/status').then((r) => { if (alive) setCapsule(r.enabled && r.writing); }).catch(() => {});
    return () => { alive = false; };
  }, [token]);

  const left = launch ? (launch.at - now - launch.offset) / 1000 : 0;
  const soon = left > 0 && left < 3600;
  const shown = Boolean(launch || hunt);
  useEffect(() => {
    if (!shown) return undefined;
    const timer = setInterval(() => setNow(Date.now()), soon ? 1000 : 30000);
    return () => clearInterval(timer);
  }, [shown, soon]);

  let invite = null;
  const open = hunt?.days?.filter((d) => d.open && !d.solved).length;
  const nearMidnight = launch && Math.abs(left) < DAY_S; // then it comes first
  if (hunt && !hunt.ended && !hunt.finishedAt && now + hunt.offset >= hunt.startsAt && (open || !capsule)) {
    const found = hunt.days.filter((d) => d.solved).length;
    invite = {
      id: `hunt${hunt.days.filter((d) => d.open).length}`, // comes back when a new clue opens
      to: '/hunt',
      title: 'The Lost Commit',
      text: !open ? `${found} of 5 pieces found` : open === 1 ? '1 clue is waiting' : `${open} clues are waiting`,
      go: open ? 'Hunt' : 'Look',
    };
  } else if (changelog && !nearMidnight) {
    invite = { id: 'changelog', to: '/2026', title: token ? 'Your 2026 is ready' : 'CodeSphere’s 2026', text: 'The year as release notes', go: 'Read' };
  } else if (capsule && !nearMidnight) {
    invite = { id: 'capsule', to: '/capsule', title: 'Write to yourself in 2027', text: 'Locked until 31 December 2027', go: 'Write' };
  } else if (launch && now + launch.offset <= launch.endsAt) {
    const { days, hours, minutes, seconds } = clockParts(left);
    const when = days > 0 ? `${days}d ${Number(hours)}h` : Number(hours) > 0 ? `${Number(hours)}h ${Number(minutes)}m` : `${minutes}:${seconds}`;
    invite = left > 0
      ? { id: 'launch', to: '/2027', title: `2027 goes live in ${when}`, text: 'Count down with the club', go: 'Join in' }
      : { id: 'live', to: '/2027', title: 'Hello, 2027!', text: 'Put your name in the sky', go: 'Launch' };
  }
  if (!invite || invite.id === hidden) return null;

  const hide = () => {
    try {
      sessionStorage.setItem(HIDE_KEY, invite.id);
    } catch {
      // Hidden until the page reloads.
    }
    setHidden(invite.id);
  };

  return (
    <aside className="ln-invite" aria-label="New Year at CodeSphere">
      <Link to={invite.to}>
        <span>
          <b>{invite.title}</b>
          <small>{invite.text}</small>
        </span>
        <span className="ln-invite-go">{invite.go}</span>
      </Link>
      <button type="button" onClick={hide} aria-label="Hide"><i className="bi bi-x-lg" aria-hidden="true" /></button>
    </aside>
  );
}
