import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProfileAvatar from './ProfileAvatar';
import MemberLink from './MemberLink';
import { apiRequest } from '../lib/api';
import { timeAgo } from '../lib/time';

const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;

// "12 people working on this · 5 finished", with a few faces for signed-in members.
export function GuidedActivity({ activity }) {
  if (!activity) return null;
  const { working, finished, started, faces } = activity;
  return (
    <div className="gb-activity">
      {faces.length > 0 && (
        <span className="gb-faces" aria-hidden="true">
          {faces.map((f) => <ProfileAvatar key={f.id} user={f} name={f.name} className="gb-avatar" loading="lazy" />)}
        </span>
      )}
      <span>
        {working > 0 && <><span className="gb-dot" aria-hidden="true" /><strong>{people(working)}</strong> working on this</>}
        {working > 0 && finished > 0 && ' · '}
        {finished > 0 && `${finished} finished`}
        {working === 0 && finished === 0 && (started > 0 ? 'Be the first to finish this' : 'Be the first to build this')}
      </span>
    </div>
  );
}

function BuilderList({ slug, status, count }) {
  const [items, setItems] = useState(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/projects/guided/${encodeURIComponent(slug)}/builders?status=${status}&page=${page}`)
      .then((r) => {
        if (cancelled) return;
        // Someone may move up the list between pages, so skip anyone already shown.
        setItems((old) => {
          const shown = page === 1 ? [] : old || [];
          const ids = new Set(shown.map((b) => b.id));
          return [...shown, ...r.items.filter((b) => !ids.has(b.id))];
        });
        setHasMore(r.hasMore);
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [slug, status, page]);

  if (error) return <p className="ph-error" role="alert">{error}</p>;
  if (!items) return <p className="ph-muted">Loading…</p>;
  const unnamed = hasMore ? 0 : Math.max(0, count - items.length);

  return (
    <>
      <ul className="gb-list">
        {items.map((b) => (
          <li key={b.id}>
            <ProfileAvatar user={b} name={b.name} className="gb-avatar large" loading="lazy" aria-hidden="true" />
            <div>
              <strong><MemberLink user={b} />{b.isMe && <span className="ph-chip">You</span>}</strong>
              {(b.department || b.year) && <small>{[b.department, b.year].filter(Boolean).join(' · ')}</small>}
              <small>
                {status === 'finished'
                  ? `Finished ${timeAgo(b.completedAt)}`
                  : `Milestone ${b.milestone} · ${b.percent}% done · active ${timeAgo(b.lastActiveAt)}`}
              </small>
            </div>
          </li>
        ))}
      </ul>
      {unnamed > 0 && <p className="ph-muted gb-unnamed">{items.length > 0 ? `and ${unnamed} more` : people(unnamed)} not shown by name</p>}
      {hasMore && <button type="button" className="ph-btn" onClick={() => setPage((p) => p + 1)}>Show more</button>}
    </>
  );
}

// "Who's building this" on a guided project page. Names are for signed-in members only.
export default function GuidedBuilders({ slug, activity, progress, signedIn, busy, onHide }) {
  const { working, finished, started } = activity;
  // Remounts the lists when my own place in them changes.
  const mine = `${Boolean(progress)}-${Boolean(progress?.completedAt)}-${Boolean(progress?.hidden)}`;

  return (
    <section className="pd-block" id="builders">
      <h2><i className="bi bi-people" aria-hidden="true" /> Who&apos;s building this</h2>
      {working === 0 && finished === 0
        ? <p className="ph-muted">Nobody is on this one right now. {started > 0 ? 'Be the first to finish it.' : 'Start it and be the first.'}</p>
        : (
          <p className="ph-muted">
            {working > 0 ? `${people(working)} active in the last 30 days` : 'Nobody is on this one right now'}
            {finished > 0 && ` · ${finished} finished`}
          </p>
        )}
      {!signedIn && working + finished > 0 && (
        <p><Link to="/login" state={{ from: `/projects/guided/${slug}` }}>Sign in</Link> to see who they are.</p>
      )}
      {signedIn && working > 0 && <BuilderList key={`working-${slug}-${mine}`} slug={slug} status="working" count={working} />}
      {signedIn && finished > 0 && (
        <>
          <h3>Completed by</h3>
          <BuilderList key={`finished-${slug}-${mine}`} slug={slug} status="finished" count={finished} />
        </>
      )}
      {progress && (
        <label className="gb-hide">
          <input type="checkbox" checked={Boolean(progress.hidden)} disabled={busy} onChange={(e) => onHide(e.target.checked)} />
          <span>Hide me from this list <small>Only signed-in members can see it. You&apos;re still included in the count.</small></span>
        </label>
      )}
    </section>
  );
}
