import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { apiRequest } from '../lib/api';
import { timeAgo } from '../lib/time';
import { openUserStream } from '../lib/realtime';
import { useAuth } from '../context/AuthContext';
import { useNotice } from '../context/NoticeContext';
import RichTextEditor from './RichTextEditor';
import BroadcastOptions from './BroadcastOptions';
import DeviceNotifications from './DeviceNotifications';
import '../css/Updates.css';
import { isAdminUser } from '../lib/roles';

const TYPE_ICONS = {
  announcement: 'bi-megaphone',
  alumni: 'bi-mortarboard',
  'forum-reply': 'bi-chat-dots',
  'forum-mention': 'bi-at',
  'forum-moderation': 'bi-shield-exclamation',
  'forum-report-reviewed': 'bi-flag',
  'reverse-result': 'bi-arrow-repeat',
  'reverse-new': 'bi-arrow-repeat',
  'news-digest': 'bi-newspaper',
  'news-daily': 'bi-lightning-charge',
  'aptitude-daily': 'bi-calculator',
  'time-capsule': 'bi-envelope-open',
  'bug-daily': 'bi-bug',
  'hunt-clue': 'bi-braces',
  birthday: 'bi-cake2',
  certificate: 'bi-patch-check',
  'event-feedback': 'bi-chat-heart',
  interview: 'bi-chat-square-quote',
  challenge: 'bi-people',
  hackathon: 'bi-trophy',
  'host-review': 'bi-megaphone',
  project: 'bi-rocket-takeoff',
  result: 'bi-clipboard-data',
  system: 'bi-info-circle',
};

const MUTE_LABELS = {
  announcement: 'Community updates & announcements',
  'forum-reply': 'Replies to discussions I follow',
  'forum-mention': 'When someone @mentions me',
  'reverse-new': 'New Reverse Coding challenges',
  'news-digest': 'New Tech Brief editions',
  'news-daily': 'Daily "Today in Tech" (8 AM)',
  'aptitude-daily': 'Daily aptitude reminder in the app (9 AM)',
  'bug-daily': 'Daily bug reminder in the app (6 PM)',
  'hunt-clue': 'New Lost Commit clue (7 PM, 1 to 5 January)',
  'event-feedback': 'Feedback after an event I attended',
};

// Live updates arrive over SSE; polling is only a slow safety net.
const POLL_MS = 5 * 60000;

// Bell with unread count and a dropdown of recent notifications.
export default function NotificationBell({ compact = false }) {
  const { user } = useAuth();
  const { showNotice } = useNotice();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [showPrefs, setShowPrefs] = useState(false);
  const [publisherOpen, setPublisherOpen] = useState(false);
  const [updateTitle, setUpdateTitle] = useState('');
  const [updateBody, setUpdateBody] = useState('');
  const [updateFiles, setUpdateFiles] = useState([]);
  const [sentTo, setSentTo] = useState('');
  const [memberQuery, setMemberQuery] = useState(null); // { text, start } while typing @… in "Sent to"
  const [members, setMembers] = useState([]);
  const [activeMember, setActiveMember] = useState(0);
  const [broadcastOptions, setBroadcastOptions] = useState({ sendNotification: true, sendEmail: true });
  const [publishing, setPublishing] = useState(false);
  const ref = useRef(null);
  const sentToRef = useRef(null);
  const isAdmin = isAdminUser(user);

  const closePublisher = useCallback(() => {
    setPublisherOpen(false);
    setMemberQuery(null);
    setMembers([]);
  }, []);

  const load = useCallback(() => apiRequest('/notifications?limit=15').then(setData).catch(() => {}), []);

  // Live: refresh as soon as the server pushes a new notification.
  useEffect(() => openUserStream(() => load()), [load]);

  // Fallback poll (only while the tab is visible).
  useEffect(() => {
    let timer;
    const tick = () => {
      if (document.visibilityState === 'visible') load();
      timer = window.setTimeout(tick, POLL_MS);
    };
    timer = window.setTimeout(tick, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!publisherOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape' && !publishing) closePublisher();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [publisherOpen, publishing, closePublisher]);

  // Suggest recipients as the admin types after "@" in "Sent to".
  useEffect(() => {
    if (!publisherOpen || !memberQuery) return undefined;
    let cancelled = false;
    const id = window.setTimeout(() => {
      apiRequest(`/announcements/members?q=${encodeURIComponent(memberQuery.text)}`)
        .then((r) => {
          if (cancelled) return;
          setMembers(r.members || []);
          setActiveMember(0);
        })
        .catch(() => {});
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [publisherOpen, memberQuery]);

  const markAll = async () => {
    await apiRequest('/notifications/read', { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
    load();
  };

  const openItem = (item) => {
    setOpen(false);
    if (!item.read) apiRequest('/notifications/read', { method: 'POST', body: JSON.stringify({ ids: [item._id] }) }).then(load).catch(() => {});
  };

  const deleteItem = async (e, item) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await apiRequest(`/notifications/${item._id}`, { method: 'DELETE' });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.filter((i) => i._id !== item._id),
          unread: item.read ? prev.unread : Math.max(0, prev.unread - 1),
        };
      });
    } catch {
      load();
    }
  };

  const toggleMute = async (type) => {
    const muted = data.muted.includes(type) ? data.muted.filter((t) => t !== type) : [...data.muted, type];
    const r = await apiRequest('/notifications/preferences', { method: 'PUT', body: JSON.stringify({ muted }) }).catch(() => null);
    if (r) setData((d) => ({ ...d, muted: r.muted }));
  };

  const selectUpdateFiles = (event) => {
    const files = Array.from(event.target.files || []);
    const allowedTypes = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf',
    ]);
    const invalidFile = files.find((file) => !allowedTypes.has(file.type) || file.size > 10 * 1024 * 1024);
    if (invalidFile) {
      showNotice({
        tone: 'error',
        kicker: 'Community update',
        title: 'Unsupported attachment',
        message: `${invalidFile.name} is unsupported or larger than 10 MB.`,
      });
      event.target.value = '';
      return;
    }
    if (updateFiles.length + files.length > 5) {
      showNotice({
        tone: 'error',
        kicker: 'Community update',
        title: 'Too many attachments',
        message: 'Attach no more than 5 files.',
      });
      event.target.value = '';
      return;
    }
    setUpdateFiles((current) => [...current, ...files]);
    event.target.value = '';
  };

  const detectRecipients = (text, caret) => {
    const match = text.slice(0, caret).match(/@([a-z0-9-]*)$/i);
    if (match) setMemberQuery({ text: match[1], start: caret - match[1].length - 1 });
    else {
      setMemberQuery(null);
      setMembers([]);
    }
  };

  const pickRecipient = (member) => {
    const caret = sentToRef.current?.selectionStart ?? sentTo.length;
    const token = `@${member.username}, `;
    const next = sentTo.slice(0, memberQuery.start) + token + sentTo.slice(caret);
    setSentTo(next);
    setMemberQuery(null);
    setMembers([]);
    requestAnimationFrame(() => {
      if (!sentToRef.current) return;
      const pos = memberQuery.start + token.length;
      sentToRef.current.focus();
      sentToRef.current.setSelectionRange(pos, pos);
    });
  };

  const closeRecipients = () => {
    setMemberQuery(null);
    setMembers([]);
  };

  const queryText = memberQuery?.text.toLowerCase() ?? null;
  const suggestions = [
    ...(!queryText || 'all'.startsWith(queryText)
      ? [{ username: 'all', name: 'All members', note: 'Notify every member' }]
      : []),
    ...members,
  ];
  const suggestionsOpen = Boolean(memberQuery) && suggestions.length > 0;

  const publishUpdate = async (event) => {
    event.preventDefault();
    if (!updateTitle.trim() || !updateBody.replace(/<[^>]*>/g, ' ').trim()) {
      showNotice({
        tone: 'error',
        kicker: 'Community update',
        title: 'Missing details',
        message: 'Add a title and update text before publishing.',
      });
      return;
    }

    const tokens = sentTo.split(/[\s,]+/).filter(Boolean);
    if (!tokens.length) {
      showNotice({
        tone: 'error',
        kicker: 'Community update',
        title: 'Choose recipients',
        message: 'Choose who receives this update: type @ to pick members, or enter @all.',
      });
      sentToRef.current?.focus();
      return;
    }
    const invalidToken = tokens.find((token) => !/^@(?:all|[a-z0-9]+(?:-[a-z0-9]+)*)$/i.test(token));
    if (invalidToken) {
      showNotice({
        tone: 'error',
        kicker: 'Community update',
        title: 'Invalid recipient',
        message: `"${invalidToken}" is not a valid @username. Use @all or comma-separated @usernames.`,
      });
      return;
    }

    const formData = new FormData();
    formData.append('title', updateTitle.trim());
    formData.append('body', updateBody);
    formData.append('sentTo', tokens.join(','));
    formData.append('sendNotification', String(broadcastOptions.sendNotification));
    formData.append('sendEmail', String(broadcastOptions.sendEmail));
    updateFiles.forEach((file) => formData.append('media', file));
    setPublishing(true);
    try {
      const result = await apiRequest('/announcements', { method: 'POST', body: formData });
      setUpdateTitle('');
      setUpdateBody('');
      setUpdateFiles([]);
      setSentTo('');
      setBroadcastOptions({ sendNotification: true, sendEmail: true });
      closePublisher();
      showNotice({
        tone: 'success',
        kicker: 'Community update',
        title: 'Update published',
        message: result.message || 'Your update is now live for the selected members.',
      });
      await load();
    } catch (error) {
      showNotice({
        tone: 'error',
        kicker: 'Community update',
        title: "Couldn't publish the update",
        message: error.message || 'Please try again.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const unread = data?.unread || 0;

  return (
    <div className={`notif ${compact ? 'is-compact' : ''}`} ref={ref}>
      <button
        type="button"
        className="notif-bell"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) load();
        }}
        aria-expanded={open}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
      >
        <i className={`bi ${unread ? 'bi-bell-fill' : 'bi-bell'}`} aria-hidden="true" />
        {unread > 0 && <span className="notif-count" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notifications">
          <div className="notif-head">
            <strong>Notifications</strong>
            <div>
              {unread > 0 && <button type="button" onClick={markAll}>Mark all read</button>}
              <button type="button" onClick={() => setShowPrefs((p) => !p)} aria-label="Notification settings" aria-expanded={showPrefs}>
                <i className="bi bi-gear" aria-hidden="true" />
              </button>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              className="notif-publish-update"
              onClick={() => setPublisherOpen(true)}
            >
              <i className="bi bi-megaphone" aria-hidden="true" />
              Publish community update
              <i className="bi bi-plus-lg" aria-hidden="true" />
            </button>
          )}

          <DeviceNotifications settingsOpen={showPrefs} />

          {showPrefs && data && (
            <div className="notif-prefs">
              <p>Notify me about:</p>
              {data.mutable.map((type) => (
                <label key={type}>
                  <input type="checkbox" checked={!data.muted.includes(type)} onChange={() => toggleMute(type)} />
                  {MUTE_LABELS[type] || type}
                </label>
              ))}
              <small>These settings also apply to notifications on your phone.</small>
              <small>Moderation and account messages are always shown.</small>
            </div>
          )}

          <ul className="notif-list">
            {!data && <li className="notif-empty">Loading…</li>}
            {data?.items.length === 0 && <li className="notif-empty">You&apos;re all caught up 🎉</li>}
            {data?.items.map((item) => (
              <li key={item._id} className={`notif-item ${item.read ? '' : 'is-unread'}`}>
                <Link to={item.link || '#'} onClick={() => openItem(item)} className="notif-item-link">
                  <i className={`bi ${TYPE_ICONS[item.type] || 'bi-bell'}`} aria-hidden="true" />
                  <span className="notif-item-content">
                    <strong>{item.title}</strong>
                    {item.body && <small className="notif-body">{item.body}</small>}
                    <small>{timeAgo(item.createdAt)}</small>
                  </span>
                </Link>
                <button
                  type="button"
                  className="notif-item-delete"
                  onClick={(e) => deleteItem(e, item)}
                  title="Delete notification"
                  aria-label={`Delete notification: ${item.title}`}
                >
                  <i className="bi bi-trash3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {publisherOpen && isAdmin && createPortal((
        <div
          className="update-publisher-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !publishing) closePublisher();
          }}
        >
          <form
            className="update-publisher"
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-publisher-title"
            onSubmit={publishUpdate}
          >
            <header className="update-publisher-header">
              <div>
                <span>COMMUNITY ANNOUNCEMENT</span>
                <h2 id="update-publisher-title">Publish an update</h2>
                <p>Share a formatted update with CodeSphere members.</p>
              </div>
              <button
                type="button"
                className="update-publisher-close"
                onClick={closePublisher}
                disabled={publishing}
                aria-label="Close update publisher"
              >
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </header>

            <div className="update-publisher-fields">
              <label className="update-publisher-label" htmlFor="update-title">Title</label>
              <input
                id="update-title"
                className="update-publisher-title-input"
                type="text"
                value={updateTitle}
                onChange={(event) => setUpdateTitle(event.target.value)}
                maxLength={120}
                placeholder="What should everyone know?"
                required
              />
              <span className="update-publisher-label">Update details</span>
              <RichTextEditor
                value={updateBody}
                onChange={setUpdateBody}
                height={260}
                placeholder="Write your update..."
              />
              <div className="update-media-row">
                <label className="update-media-picker">
                  <i className="bi bi-paperclip" aria-hidden="true" />
                  Add images or PDFs
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                    multiple
                    onChange={selectUpdateFiles}
                  />
                </label>
                <small>Up to 5 files · 10 MB each</small>
              </div>
              {updateFiles.length > 0 && (
                <ul className="update-file-list">
                  {updateFiles.map((file, index) => (
                    <li key={`${file.name}-${file.lastModified}-${index}`}>
                      <i className={`bi ${file.type === 'application/pdf' ? 'bi-file-earmark-pdf' : 'bi-image'}`} aria-hidden="true" />
                      <span>{file.name}</span>
                      <button
                        type="button"
                        onClick={() => setUpdateFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}
                        aria-label={`Remove ${file.name}`}
                      >
                        <i className="bi bi-x" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <label className="update-publisher-label" htmlFor="update-sent-to">Sent to</label>
              <div className="update-recipients-box">
                <input
                  id="update-sent-to"
                  ref={sentToRef}
                  className="update-publisher-sent-to"
                  type="text"
                  value={sentTo}
                  onChange={(event) => {
                    setSentTo(event.target.value);
                    detectRecipients(event.target.value, event.target.selectionStart);
                  }}
                  onKeyDown={(event) => {
                    if (!suggestionsOpen) return;
                    if (event.key === 'ArrowDown') {
                      event.preventDefault();
                      setActiveMember((i) => (i + 1) % suggestions.length);
                    } else if (event.key === 'ArrowUp') {
                      event.preventDefault();
                      setActiveMember((i) => (i - 1 + suggestions.length) % suggestions.length);
                    } else if (event.key === 'Enter' || event.key === 'Tab') {
                      event.preventDefault();
                      pickRecipient(suggestions[activeMember]);
                    } else if (event.key === 'Escape') {
                      event.preventDefault();
                      event.stopPropagation();
                      closeRecipients();
                    }
                  }}
                  onBlur={() => window.setTimeout(closeRecipients, 150)}
                  placeholder="Type @ to search members, or @all for everyone"
                  spellCheck="false"
                  aria-autocomplete="list"
                  aria-expanded={suggestionsOpen}
                />
                {suggestionsOpen && (
                  <ul className="recipient-list" role="listbox" aria-label="Members to notify">
                    {suggestions.map((member, index) => (
                      <li
                        key={member.username}
                        role="option"
                        aria-selected={index === activeMember}
                        className={index === activeMember ? 'is-active' : ''}
                        onMouseDown={(event) => {
                          event.preventDefault();
                          pickRecipient(member);
                        }}
                      >
                        {member.profileImage?.url || member.profilePhoto?.url || member.avatarUrl ? (
                          <img
                            className="recipient-avatar"
                            src={member.profileImage?.url || member.profilePhoto?.url || member.avatarUrl}
                            alt=""
                          />
                        ) : (
                          <span className="recipient-avatar recipient-avatar--fallback" aria-hidden="true">
                            {member.username === 'all' ? (
                              <i className="bi bi-people-fill" />
                            ) : (
                              (member.name || member.username || '?').slice(0, 1).toUpperCase()
                            )}
                          </span>
                        )}
                        <div className="recipient-meta">
                          <strong>{member.name}</strong>
                          <small>@{member.username}</small>
                          {member.note || member.email ? <small>{member.note || member.email}</small> : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <small className="update-publisher-hint">
                The update stays public. This only controls who receives the notification and email.
              </small>
              <BroadcastOptions value={broadcastOptions} onChange={setBroadcastOptions} allowEmail />
            </div>

            <footer className="update-publisher-footer">
              <span>Choose how to notify members when you publish</span>
              <div>
                <button type="button" className="update-publisher-cancel" onClick={closePublisher} disabled={publishing}>Cancel</button>
                <button type="submit" className="update-publisher-submit" disabled={publishing}>
                  <i className={`bi ${publishing ? 'bi-arrow-repeat' : 'bi-send'}`} aria-hidden="true" />
                  {publishing ? 'Publishing…' : 'Publish update'}
                </button>
              </div>
            </footer>
          </form>
        </div>
      ), document.body)}
    </div>
  );
}
