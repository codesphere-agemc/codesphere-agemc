import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';

function Comments({ title, list }) {
  if (!list.length) return null;
  return (
    <div className="aea-comments">
      <h3>{title}</h3>
      {/* Two people may write the same thing, so the place in the list is the key. */}
      <ul>{list.map((text, i) => <li key={i}>{text}</li>)}</ul>
    </div>
  );
}

// Admin: what attendees thought of an event, without names.
export default function AdminEventFeedback({ eventId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let gone = false;
    apiRequest(`/events/admin/${eventId}/feedback`)
      .then((r) => { if (!gone) setData(r); })
      .catch((e) => { if (!gone) setError(e.message); });
    return () => { gone = true; };
  }, [eventId]);

  const most = Math.max(1, ...(data?.ratings || []).map((r) => r.count));
  return (
    <section className="aea-part" aria-labelledby="aea-feedback">
      <h2 id="aea-feedback">Feedback</h2>
      {error && <p className="sv-msg is-error" role="alert">{error}</p>}
      {data && data.count === 0 && <p className="sv-muted">No answers yet. Attendees are asked when the event ends, and have a week to reply.</p>}
      {data?.count > 0 && (
        <>
          <p><strong className="aea-average">{data.average}</strong> out of 5, from {data.count} of {data.attended} who came</p>
          <ul className="aea-bars">
            {data.ratings.map((r) => (
              <li key={r.stars}>
                <span>{r.stars}</span>
                <span className="aea-bar" aria-hidden="true"><i style={{ width: `${(r.count / most) * 100}%` }} /></span>
                <span>{r.count}</span>
              </li>
            ))}
          </ul>
          <Comments title="Most useful" list={data.useful} />
          <Comments title="What to change" list={data.change} />
          <p className="sv-muted">Names are left out and comments are in random order.</p>
        </>
      )}
    </section>
  );
}
