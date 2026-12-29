import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import {
  cardFile, cardHeight, CARD_WIDTH, dayName, drawCard, hourName, inIndia, monthName, notes, number,
} from '../lib/changelog';
import { saveFile } from '../lib/saveFile';
import { seen } from '../lib/seen';
import { sharePicture } from '../lib/share';
import { useSeo } from '../lib/seo';
import '../css/Hunt.css';
import '../css/Changelog2026.css';

const plural = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;

function Card({ card, name }) {
  const canvas = useRef(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => { drawCard(canvas.current, card); }, [card]);

  const run = (id, work) => async () => {
    setBusy(id);
    setMessage('');
    try {
      setMessage((await work()) === 'saved' ? 'Picture saved.' : '');
    } catch (error) {
      // Closing the app's share sheet isn't a problem.
      if (!/cancel/i.test(error?.message || '')) setMessage('Could not make the picture. Try again.');
    } finally {
      setBusy('');
    }
  };
  const share = run('share', async () => sharePicture(await cardFile(card, 'post'), {
    title: 'CodeSphere 2026', text: card.isClub ? 'CodeSphere’s 2026, as release notes:' : 'My 2026 on CodeSphere, as release notes. See yours:', path: '/2026',
  }));
  const save = (shape) => run(shape, async () => {
    const file = await cardFile(card, shape);
    await saveFile(file, file.name);
    return 'saved';
  });
  const top = notes(card.who.totals, card.isClub).slice(0, 5).map((n) => `${number(n.n)} ${n.text}`).join(', ');

  return (
    <div className="cl-card">
      <canvas ref={canvas} width={CARD_WIDTH} height={cardHeight('post')} role="img" aria-label={`${name}: CodeSphere changelog v2026. ${top || 'New member'}.`} />
      <div className="hu-actions">
        <button type="button" className="hu-btn is-main" disabled={Boolean(busy)} onClick={share}>{busy === 'share' ? 'Making it…' : 'Share card'}</button>
        <button type="button" className="hu-btn" disabled={Boolean(busy)} onClick={save('post')}>Save for a post</button>
        <button type="button" className="hu-btn" disabled={Boolean(busy)} onClick={save('story')}>Save for a story</button>
      </div>
      <p className="hu-quiet" role="status">{message}</p>
    </div>
  );
}

function Release({ month, counts, isClub }) {
  const list = notes(counts, isClub);
  if (!list.length && !counts.missed) return null;
  const sections = ['Fixed', 'Added'].map((title) => ({ title, list: list.filter((n) => n.section === title) })).filter((s) => s.list.length);
  return (
    <section className="cl-release" aria-labelledby={`cl-${month}`}>
      <h2 id={`cl-${month}`}>v{month.replace('-', '.')} <span>{monthName(month)}</span></h2>
      <div>
        {sections.map((s) => (
          <div key={s.title}>
            <h3>{s.title}</h3>
            <ul>{s.list.map((n) => <li key={n.id}><b>{number(n.n)}</b> {n.text}</li>)}</ul>
          </div>
        ))}
        {counts.missed > 0 && (
          <div className="is-issue">
            <h3>Known issues</h3>
            <ul><li><b>{number(counts.missed)}</b> daily {counts.missed === 1 ? 'bug' : 'bugs'} got away</li></ul>
          </div>
        )}
      </div>
    </section>
  );
}

// The year in a sentence or two, only from what there is to say.
function Summary({ who, isClub }) {
  const parts = [];
  if (who.activeDays) parts.push(isClub ? `Somebody was here on ${plural(who.activeDays, 'day')}.` : `Active on ${plural(who.activeDays, 'day')}${who.bestRun > 1 ? `, ${who.bestRun} of them in a row` : ''}.`);
  if (who.busiest?.count > 1) parts.push(`${dayName(who.busiest.day)} was the busiest day.`);
  if (who.hour !== null) parts.push(`The favourite hour was between ${hourName(who.hour)}.`);
  return parts.length ? <p>{parts.join(' ')}</p> : null;
}

// /2026: my year on CodeSphere, and the club's, as release notes.
export default function Changelog2026() {
  useSeo({ title: 'The 2026 changelog', path: '/2026', description: 'What CodeSphere’s members fixed and added in 2026, written as release notes.', noindex: true });
  const { user, token } = useAuth();
  const [loaded, setLoaded] = useState(null); // { token, data } or { token, error }
  const [again, setAgain] = useState(0);
  const [clubPicked, setClubPicked] = useState(false);
  const [next, setNext] = useState(false); // is the launch page open?
  const [invite, setInvite] = useState(false); // may the card ask people to it?
  const [capsule, setCapsule] = useState(false); // and the time capsule?

  useEffect(() => {
    let gone = false;
    apiRequest('/changelog')
      .then((data) => {
        if (gone) return;
        setLoaded({ token, data });
        if (data.open) seen('changelog_2026', true);
      })
      .catch((error) => { if (!gone) setLoaded({ token, error: error.message }); });
    apiRequest('/launch').then((r) => { if (gone) return; setNext(Boolean(r.open)); setInvite(Boolean(r.open && r.enabled && r.now < r.at)); }).catch(() => {});
    apiRequest('/capsule/status').then((r) => { if (!gone) setCapsule(r.enabled && r.writing); }).catch(() => {});
    return () => { gone = true; };
  }, [token, again]);

  const current = loaded?.token === token ? loaded : null;
  const data = current?.data;
  const isClub = clubPicked || !data?.mine;
  const card = useMemo(() => {
    if (!data?.open) return null;
    const { mine, club, firstDay, lastDay, today } = data;
    if (isClub) {
      return { isClub, firstDay, lastDay, today, invite, who: { ...club, title: 'Everyone at CodeSphere', since: firstDay, subtitle: `${plural(club.members, 'member')}, ${number(club.xp)} XP` } };
    }
    const since = mine.joinedAt && inIndia(mine.joinedAt) > firstDay ? inIndia(mine.joinedAt) : firstDay;
    const subtitle = mine.xp ? `${mine.level ? `${mine.level}, ` : ''}${number(mine.xp)} XP` : `Joined on ${dayName(since)}`;
    return { isClub, firstDay, lastDay, today, invite, who: { ...mine, title: mine.name, since, subtitle } };
  }, [data, isClub, invite]);

  if (data && !data.open) return <Navigate to="/" replace />;

  const who = card?.who;
  const empty = who && !who.months.length;
  return (
    <main className="hu-page">
      <header className="hu-top">
        <Link to="/"><i className="bi bi-arrow-left" aria-hidden="true" /> CodeSphere</Link>
        {data && !data.enabled && <span className="hu-quiet">Preview: only admins see this</span>}
      </header>
      <div className="hu-body cl-body">
        {current?.error && <p role="alert">{current.error} <button type="button" className="hu-btn" onClick={() => setAgain((n) => n + 1)}>Try again</button></p>}
        {!current && <p className="hu-quiet" role="status">Writing the release notes…</p>}
        {card && (
          <>
            <Card key={isClub ? 'club' : 'mine'} card={card} name={who.title} />
            <div className="cl-notes">
              <div className="hu-intro">
                <h1>{isClub ? 'The club’s 2026' : 'Your 2026'}</h1>
                {empty ? (
                  <p>Nothing shipped yet, so your first release is still ahead. Fix today’s bug and it starts here.</p>
                ) : <Summary who={who} isClub={isClub} />}
                {!data.final && <p className="hu-quiet">Still counting until midnight on 31 December.</p>}
                <div className="hu-actions">
                  {data.mine && (
                    <div className="cl-switch" role="group" aria-label="Whose 2026">
                      <button type="button" aria-pressed={!isClub} onClick={() => setClubPicked(false)}>Mine</button>
                      <button type="button" aria-pressed={isClub} onClick={() => setClubPicked(true)}>The club’s</button>
                    </div>
                  )}
                  {!user && <><Link className="hu-btn is-main" to="/login">Sign in to see yours</Link><Link className="hu-btn" to="/register">Join</Link></>}
                  {empty && <Link className="hu-btn is-main" to="/playground">Fix today’s bug</Link>}
                </div>
              </div>
              {(next || capsule) && (
                <section className="cl-release is-next">
                  <h2>v2027.0 <span>{data.final ? 'Out now' : 'Next release'}</span></h2>
                  {next && <p>{data.final ? 'It’s live. ' : 'Goes live at midnight on 1 January. '}<Link to="/2027">{data.final ? 'See the launch' : 'Count down with us'}</Link></p>}
                  {capsule && <p>What should be in it? <Link to="/capsule">Write yourself a letter for the end of 2027</Link></p>}
                </section>
              )}
              {[...who.months].reverse().map((m) => <Release key={m.month} {...m} isClub={isClub} />)}
              {!isClub && who.badges.length > 0 && <p className="cl-names"><b>Badges earned:</b> {who.badges.join(', ')}</p>}
              {who.events.length > 0 && <p className="cl-names"><b>{isClub ? 'Events:' : 'Events attended:'}</b> {who.events.join(', ')}</p>}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
