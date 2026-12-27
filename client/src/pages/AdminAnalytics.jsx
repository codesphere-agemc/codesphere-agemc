import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import ColumnChart from '../components/ColumnChart';
import MemberLink from '../components/MemberLink';
import ProfileAvatar from '../components/ProfileAvatar';
import { apiRequest } from '../lib/api';
import { timeAgo } from '../lib/time';
import { EMAIL_KINDS, JOBS, SECTION_NAMES, STATUS, clock, dayLabel, duration, hourLabel, quotaLevel } from '../lib/insights';
import '../css/AdminAnalytics.css';

const RANGES = [7, 30, 90];
const REFRESH_MS = 60 * 1000;

function Tile({ label, value, children }) {
  return <div className="aa-tile"><p>{label}</p><strong>{value}</strong><small>{children}</small></div>;
}

function Change({ now, before, period }) {
  if (before === null) return 'No earlier data to compare yet';
  const diff = now - before;
  return `${diff === 0 ? 'Same as' : `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than`} ${period}`;
}

function Meter({ label, percent, text, warn = 80, critical = 93 }) {
  const level = percent === null ? '' : percent >= critical ? 'critical' : percent >= warn ? 'warning' : 'good';
  return (
    <div className="aa-meter">
      <div><span>{label}</span><strong>{text}</strong></div>
      {percent !== null && <span className={`aa-track ${level}`} aria-hidden="true"><span style={{ width: `${Math.min(100, percent)}%` }} /></span>}
    </div>
  );
}

function Bars({ rows, empty }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="aa-muted">{empty}</p>;
  return (
    <ul className="aa-bars">
      {rows.map((r) => (
        <li key={r.label}>
          <span>{r.label}</span>
          <span className="aa-bar" aria-hidden="true"><span style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <strong>{r.value.toLocaleString('en-IN')}</strong>
        </li>
      ))}
    </ul>
  );
}

function People({ query, refresh, empty, render }) {
  const [state, setState] = useState({ query: '', items: null, error: '' });

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/insights/members?${query}`)
      .then((r) => !cancelled && setState({ query, items: r.items, error: '' }))
      .catch((e) => !cancelled && setState({ query, items: null, error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [query, refresh]);

  if (state.query !== query) return <p className="aa-muted">Loading…</p>;
  if (state.error) return <p className="aa-alert critical" role="alert">{state.error}</p>;
  if (!state.items.length) return <p className="aa-muted">{empty}</p>;
  return (
    <ul className="aa-people">
      {state.items.map((m) => (
        <li key={m.id}>
          <ProfileAvatar user={m} name={m.name} className="aa-avatar" loading="lazy" aria-hidden="true" />
          <div>
            <strong><MemberLink user={m} /></strong>
            <small>{[m.department, m.year].filter(Boolean).join(' · ')}</small>
            <small>{render(m)}</small>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function AdminAnalytics() {
  const { hash } = useLocation();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [list, setList] = useState(''); // a day, or "away"
  const peopleRef = useRef(null);
  const loadedAt = data?.loadedAt;

  const load = useCallback(async (isStale = () => false) => {
    try {
      const r = await apiRequest(`/insights?days=${days}`);
      if (isStale()) return;
      setData({ ...r, loadedAt: Date.now() });
      setError('');
    } catch (e) {
      if (!isStale()) setError(e.message);
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [days]);

  // Load now, then every minute while the page is in front.
  useEffect(() => {
    let stale = false;
    const run = () => load(() => stale);
    run();
    const timer = setInterval(() => document.visibilityState === 'visible' && run(), REFRESH_MS);
    return () => {
      stale = true;
      clearInterval(timer);
    };
  }, [load]);

  // The home cards link to a section, which exists only once the data is in.
  const ready = Boolean(data);
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [ready, hash]);

  const pick = (day) => {
    setList(day);
    peopleRef.current?.scrollIntoView({ block: 'nearest' });
  };

  const m = data?.members;
  const e = data?.emails;
  const s = data?.server;
  const status = s && STATUS[s.status.level];
  const shownList = list || data?.today;
  const hasEstimate = m?.days.some((d) => d.estimated);
  const tick = days === 7 ? 1 : days === 30 ? 7 : 30;
  const dayColumns = (field) => m.days.map((d) => ({
    key: d.day,
    label: dayLabel(d.day, { weekday: 'short', day: 'numeric', month: 'short' }),
    tick: dayLabel(d.day),
    value: d[field] || 0,
    light: field === 'members' && d.estimated,
    note: field === 'members' && d.estimated ? 'estimate' : d.day === data.today ? 'so far' : '',
  }));

  return (
    <>
      <Navbar />
      <main className="aa-page">
        <div className="container aa-body">
          <header className="aa-head">
            <div>
              <h1><i className="bi bi-graph-up" aria-hidden="true" /> Analytics</h1>
              <p className="aa-muted">Who is using CodeSphere, how many emails are left, and how the server is coping.</p>
            </div>
            <div className="aa-controls">
              <div role="group" aria-label="Period">
                {RANGES.map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => { if (n !== days) { setLoading(true); setDays(n); } }}>{n} days</button>)}
              </div>
              <button type="button" onClick={() => { setLoading(true); load(); }} disabled={loading}><i className="bi bi-arrow-clockwise" aria-hidden="true" /> Refresh</button>
            </div>
          </header>

          {error && <p className="aa-alert critical" role="alert"><i className="bi bi-x-octagon-fill" aria-hidden="true" /> {error}</p>}
          {!data && !error && <p className="aa-muted">Loading…</p>}

          {data && (
            <div className={loading ? 'aa-stale' : ''} aria-busy={loading}>
              {!data.recording && (
                <p className="aa-alert warning">
                  <i className="bi bi-info-circle-fill" aria-hidden="true" /> This is a local copy of the site, so visits here aren&apos;t recorded.
                  The live site records them once this version is deployed there.
                </p>
              )}

              {/* ---------- Members ---------- */}
              <section id="members" aria-labelledby="aa-members">
                <h2 id="aa-members">Members</h2>
                <div className="aa-tiles">
                  <Tile label="Online now" value={data.online.members + data.online.visitors}>{data.online.members} members, {data.online.visitors} not signed in</Tile>
                  <Tile label="Active today" value={m.today}><Change now={m.today} before={m.yesterday} period="all of yesterday" /></Tile>
                  <Tile label="Active in 7 days" value={m.week}><Change now={m.week} before={m.lastWeek} period="the 7 days before" /></Tile>
                  <Tile label="Active in 30 days" value={m.month}><Change now={m.month} before={m.lastMonth} period="the 30 days before" /></Tile>
                </div>
                <p className="aa-muted aa-line">
                  {m.total} registered members. {m.visitorsToday} {m.visitorsToday === 1 ? 'person' : 'people'} visited today without signing in. Admins aren&apos;t counted.
                </p>

                <div className="aa-grid">
                  <div className="aa-card">
                    <ColumnChart title="Active members per day" unit={['member', 'members']} data={dayColumns('members')} tickEvery={tick} onPick={pick} pickLabel="See who was active" />
                    {hasEstimate && (
                      <p className="aa-key">
                        <span><i className="aa-swatch" aria-hidden="true" /> Counted</span>
                        <span><i className="aa-swatch light" aria-hidden="true" /> Estimate from saved activity, before counting began{m.trackedSince ? ` on ${dayLabel(m.trackedSince)}` : ''}. The real number was higher.</span>
                      </p>
                    )}
                    {m.trackedSince && <p className="aa-muted">Select a counted day to see who was active.</p>}
                  </div>
                  <div className="aa-card">
                    <ColumnChart title="New sign-ups per day" unit={['sign-up', 'sign-ups']} data={dayColumns('signups')} tickEvery={tick} />
                  </div>
                  <div className="aa-card">
                    <ColumnChart
                      title="Busiest hours"
                      unit={['page view', 'page views']}
                      tickEvery={6}
                      data={m.hours.map((value, h) => ({ key: String(h), label: hourLabel(h), value }))}
                    />
                  </div>
                  <div className="aa-card">
                    <h3>Most used sections</h3>
                    <Bars rows={m.sections.map((x) => ({ label: SECTION_NAMES[x.id] || x.id, value: x.views }))} empty="No page views recorded yet." />
                    {m.sections.length > 0 && <p className="aa-muted">Page views in the last {days} days.</p>}
                  </div>
                </div>

                <div className="aa-card" ref={peopleRef}>
                  <div className="aa-listhead">
                    <h3>{shownList === 'away' ? 'Members who stopped coming' : `Active on ${dayLabel(shownList, { day: 'numeric', month: 'long' })}`}</h3>
                    <div className="aa-controls">
                      <label>Day <input type="date" value={shownList === 'away' ? '' : shownList} max={data.today} min={m.trackedSince || data.today} onChange={(ev) => ev.target.value && setList(ev.target.value)} /></label>
                      <button type="button" aria-pressed={shownList === 'away'} onClick={() => setList(shownList === 'away' ? '' : 'away')}>Not seen for 14 days</button>
                    </div>
                  </div>
                  {shownList === 'away'
                    ? <People key="away" query="away=1" refresh={loadedAt} empty="Nobody yet. Members appear here when they were active before but haven't come back for 14 days." render={(p) => `Last seen ${timeAgo(p.lastAt)}`} />
                    : <People key={shownList} query={`day=${shownList}`} refresh={loadedAt} empty="No members were recorded on this day." render={(p) => `${clock(p.firstAt)} to ${clock(p.lastAt)} · ${p.sections.map((x) => SECTION_NAMES[x] || x).join(', ')}`} />}
                  <p className="aa-muted">Names are kept for {data.keepDays} days, then only the totals stay.</p>
                </div>
              </section>

              {/* ---------- Emails ---------- */}
              <section id="emails" aria-labelledby="aa-emails">
                <h2 id="aa-emails">Emails</h2>
                {!e.configured && <p className="aa-alert warning"><i className="bi bi-exclamation-triangle-fill" aria-hidden="true" /> Email isn&apos;t set up on this server.</p>}
                {e.configured && quotaLevel(e.quota) === 'critical' && (
                  <p className="aa-alert critical"><i className="bi bi-x-octagon-fill" aria-hidden="true" /> Announcements are paused: the {e.quota.left} emails left are kept for sign-up codes and password resets.</p>
                )}
                {e.configured && quotaLevel(e.quota) === 'warning' && (
                  <p className="aa-alert warning"><i className="bi bi-exclamation-triangle-fill" aria-hidden="true" /> Running low: {e.quota.left} emails left today.</p>
                )}
                <div className="aa-tiles">
                  <Tile label={e.quota.limit ? 'Left today' : 'Email credits left'} value={e.quota.left}>
                    {e.quota.limit ? `of ${e.quota.limit}` : 'on your Brevo plan'}{e.quota.source === 'estimate' && ' (estimate: Brevo did not answer)'}
                  </Tile>
                  <Tile label="Can be used for announcements" value={e.quota.bulkLeft}>{e.quota.reserve} are kept for sign-up codes and password resets</Tile>
                </div>
                <div className="aa-grid">
                  <div className="aa-card">
                    <ColumnChart title="Emails sent per day" unit={['email', 'emails']} tickEvery={tick} data={e.days.map((d) => ({ key: d.day, label: dayLabel(d.day, { weekday: 'short', day: 'numeric', month: 'short' }), tick: dayLabel(d.day), value: d.sent, note: d.failed ? `${d.failed} failed` : '' }))} />
                    <p className="aa-muted">Counted from the day this page went live.</p>
                  </div>
                  <div className="aa-card">
                    <h3>Today by type</h3>
                    <div className="aa-scroll">
                      <table className="aa-table">
                        <thead><tr><th scope="col">Type</th><th scope="col">Sent</th><th scope="col">Failed</th><th scope="col">Stopped</th></tr></thead>
                        <tbody>{e.today.map((k) => <tr key={k.kind}><th scope="row">{EMAIL_KINDS[k.kind]}</th><td>{k.sent}</td><td>{k.failed}</td><td>{k.stopped}</td></tr>)}</tbody>
                      </table>
                    </div>
                    <p className="aa-muted">Stopped means it would have used emails kept for codes.</p>
                  </div>
                </div>
                {e.events.length > 0 && (
                  <div className="aa-card">
                    <h3>Latest bulk emails and problems</h3>
                    <ul className="aa-events">
                      {e.events.map((x) => (
                        <li key={x.id}>
                          <span className={`aa-level ${x.status === 'sent' ? 'good' : x.status === 'failed' ? 'critical' : 'warning'}`}>
                            <i className={`bi ${x.status === 'sent' ? 'bi-check-circle-fill' : x.status === 'failed' ? 'bi-x-octagon-fill' : 'bi-pause-circle-fill'}`} aria-hidden="true" /> {{ sent: 'Sent', failed: 'Failed', stopped: 'Stopped' }[x.status]}
                          </span>
                          <div><strong>{x.subject || EMAIL_KINDS[x.kind]}</strong><small>{x.count} {x.count === 1 ? 'email' : 'emails'} · {timeAgo(x.at)}{x.reason && ` · ${x.reason}`}</small></div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              {/* ---------- Server ---------- */}
              <section id="server" aria-labelledby="aa-server">
                <h2 id="aa-server">Server load</h2>
                <div className={`aa-alert ${s.status.level}`}>
                  <i className={`bi ${status.icon}`} aria-hidden="true" />
                  <div>
                    <strong>{status.label}</strong>
                    {s.status.reasons.length ? <ul>{s.status.reasons.map((r) => <li key={r}>{r}</li>)}</ul> : <p>One server is enough for the current traffic.</p>}
                    {s.status.level !== 'good' && <p>If this keeps happening at busy times, move to a bigger hosting plan first. Adding a second server also needs code changes.</p>}
                  </div>
                </div>
                <div className="aa-tiles">
                  <Tile label="Requests per minute" value={s.perMinute < 10 ? s.perMinute.toFixed(1) : Math.round(s.perMinute)}>{s.requestsLastHour.toLocaleString('en-IN')} in the last hour</Tile>
                  <Tile label="Average response" value={duration(s.averageMs)}>{s.p95Ms === null ? 'No requests in the last hour' : `95 in 100 finish within ${duration(s.p95Ms)}`}</Tile>
                  <Tile label="Failed requests" value={`${s.errorPercent}%`}>{s.errors} in the last hour</Tile>
                  <Tile label="Running since" value={timeAgo(s.startedAt)}>It restarts on every deploy</Tile>
                </div>
                <div className="aa-grid">
                  <div className="aa-card">
                    <h3>How full it is</h3>
                    <Meter label="Memory" percent={s.memoryPercent} text={s.memoryLimitMb ? `${s.memoryMb} of ${s.memoryLimitMb} MB` : `${s.memoryMb} MB used`} />
                    <Meter label="Processor" percent={s.cpuPercent} text={s.cpuPercent === null ? 'Measuring…' : `${s.cpuPercent}% busy`} warn={70} critical={90} />
                    <Meter label="Database storage" percent={s.database.percent} text={s.database.sizeMb === null ? 'Not available' : `${s.database.sizeMb} of ${s.database.limitMb} MB`} critical={95} />
                    <p className="aa-muted">{s.database.ok ? `The database answers in ${s.database.pingMs} ms.` : 'The database is not answering.'}</p>
                  </div>
                  <div className="aa-card">
                    <ColumnChart title="Requests in the last hour" unit={['request', 'requests']} tickEvery={15} data={s.minutes.map((value, i) => ({ key: String(i), label: i === 59 ? 'This minute' : `${59 - i} min ago`, tick: i === 59 ? 'Now' : `${59 - i} min`, value }))} />
                  </div>
                </div>
                <div className="aa-card">
                  <h3>Slowest parts of the site, last hour</h3>
                  {s.slowRoutes.length === 0 ? <p className="aa-muted">Not enough requests yet.</p> : (
                    <div className="aa-scroll">
                      <table className="aa-table">
                        <thead><tr><th scope="col">Request</th><th scope="col">Times</th><th scope="col">Average</th><th scope="col">Slowest</th></tr></thead>
                        <tbody>{s.slowRoutes.map((r) => <tr key={r.route}><th scope="row"><code>{r.route}</code></th><td>{r.count}</td><td>{duration(r.averageMs)}</td><td>{duration(r.slowestMs)}</td></tr>)}</tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>

              {/* ---------- Jobs ---------- */}
              <section id="jobs" aria-labelledby="aa-jobs">
                <h2 id="aa-jobs">Scheduled jobs</h2>
                <div className="aa-card aa-scroll">
                  <table className="aa-table">
                    <thead><tr><th scope="col">Job</th><th scope="col">Status</th><th scope="col">Last run</th><th scope="col">Result</th></tr></thead>
                    <tbody>
                      {data.jobs.map((j) => (
                        <tr key={j.id}>
                          <th scope="row">{JOBS[j.id]}</th>
                          <td>{j.on ? 'On' : 'Turned off'}</td>
                          <td>{j.lastRunAt ? timeAgo(j.lastRunAt) : 'Never'}</td>
                          <td>{j.failed.length ? `Failed: ${j.failed.join(', ')}` : j.sent !== undefined && j.sent !== null ? `${j.sent} ${['aptitude-daily', 'bug-daily', 'hunt-clue'].includes(j.id) ? 'members notified' : 'emails sent'}${j.skipped ? `, ${j.skipped} members left out by the email limit` : ''}` : j.lastRunAt ? 'OK' : 'None'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <p className="aa-muted">Updates every minute. All times are India time.</p>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
