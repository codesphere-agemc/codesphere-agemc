import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import MemberLink from './MemberLink';
import ProfileAvatar from './ProfileAvatar';
import '../css/Teammates.css';

const send = (path, method, body) => apiRequest(`/teammates${path}`, { method, body: body && JSON.stringify(body) });
const CONTACT = 'Leave out phone numbers and email addresses.';

const Who = ({ user, note }) => (
  <div className="tm-who">
    <ProfileAvatar user={user} name={user.name} className="tm-avatar" fallbackClassName="tm-avatar" aria-hidden="true" />
    <span><MemberLink user={user} />{note && <small>{note}</small>}</span>
  </div>
);

// Writing a post: for the team you lead, for a project of yours, or for yourself.
function Write({ slug, data, mine, act }) {
  const inHub = !slug;
  const [open, setOpen] = useState(false);
  const [project, setProject] = useState('');
  const [text, setText] = useState('');
  const forTeam = inHub ? Boolean(project) : data.can === 'team';
  const existing = mine.find((p) => (inHub ? (p.project?.id || '') === project : true));

  if (!open) {
    const label = !inHub && mine.length ? 'Edit your post' : inHub ? 'Write a post' : forTeam ? 'Our team needs someone' : 'I’m looking for a team';
    return <div><button type="button" className="tm-btn is-main" onClick={() => { setText(!inHub && mine[0] ? mine[0].text : ''); setOpen(true); }}>{label}</button></div>;
  }
  const submit = async (e) => {
    e.preventDefault();
    const done = await act(() => send('', 'POST', { text, ...(inHub ? { project: project || undefined } : { hackathon: slug }) }), 'Your post is up.');
    if (done) setOpen(false);
  };
  return (
    <form className="tm-form" onSubmit={submit}>
      {inHub && data.projects.length > 0 && (
        <label>
          Who is this for?
          <select value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">Me: I’m looking for a project to join</option>
            {data.projects.map((p) => <option key={p.id} value={p.id}>My project needs someone: {p.title}</option>)}
          </select>
        </label>
      )}
      <label>
        {forTeam ? 'Who do you need, and for what?' : 'What can you do, and what do you want to work on?'}
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} required minLength={10} maxLength={400} placeholder={forTeam ? 'Someone who can design the screens in Figma' : 'Second year. I know Python and some Flask'} />
      </label>
      <p className="tm-soft">{CONTACT} People reply here.{existing && ' This replaces your earlier post.'}</p>
      <div className="tm-row">
        <button type="submit" className="tm-btn is-main">Post</button>
        <button type="button" className="tm-btn" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

// Asking to join a team, or inviting someone to yours.
function Reply({ post, slug, projects, act }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [project, setProject] = useState(projects[0]?.id || '');
  const invite = post.kind === 'looking';
  const pick = invite && !slug;

  if (post.asked === 'waiting') {
    return (
      <div className="tm-row">
        <span className="tm-soft">{invite ? 'Invitation sent.' : 'You asked to join.'}</span>
        <button type="button" className="tm-btn" onClick={() => act(() => send(`/${post.id}/ask`, 'DELETE'), 'Taken back.')}>Take it back</button>
      </div>
    );
  }
  if (post.asked === 'declined') return <p className="tm-soft">They said no this time.</p>;
  if (post.asked || !post.canAsk) return null;
  if (!open) return <div><button type="button" className="tm-btn" onClick={() => setOpen(true)}>{invite ? 'Invite to my team' : 'Ask to join'}</button></div>;
  return (
    <form className="tm-form" onSubmit={(e) => { e.preventDefault(); act(() => send(`/${post.id}/ask`, 'POST', { message, project: pick ? project : undefined }), invite ? 'Invitation sent.' : 'Sent. You’ll get a notification when they answer.'); }}>
      {pick && <label>Which project?<select value={project} onChange={(e) => setProject(e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}
      <label>Message (optional)<textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={400} /></label>
      <p className="tm-soft">{CONTACT}</p>
      <div className="tm-row">
        <button type="submit" className="tm-btn is-main">{invite ? 'Send invitation' : 'Send request'}</button>
        <button type="button" className="tm-btn" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

function Post({ post, slug, projects, act }) {
  const team = post.kind === 'team';
  const answer = (r, accept) => act(
    () => send(`/${post.id}/answer`, 'POST', { user: r.user.id, accept }),
    !accept ? 'They’ve been told.' : team ? `${r.user.name} is on the team.` : 'You’re on the team.',
  );
  const title = post.team ? `${post.team.name} needs someone` : post.project
    ? <>{post.project.slug ? <Link to={`/projects/${post.project.slug}`}>{post.project.title}</Link> : post.project.title} needs someone</>
    : slug ? 'Looking for a team' : 'Looking for a project';
  return (
    <li className={`tm-post ${post.mine ? 'is-mine' : ''}`}>
      <h3>{title}</h3>
      <p>{post.text}</p>
      <Who user={post.author} note={[post.mine ? 'Your post' : post.author.year, post.team && `${post.team.members} of ${post.team.max} in the team`].filter(Boolean).join(', ')} />
      <Reply post={post} slug={slug} projects={projects} act={act} />
      {post.mine && (post.requests.length ? (
        <ul className="tm-replies" aria-label="Replies">
          {post.requests.map((r) => (
            <li key={r.user.id}>
              <Who user={r.user} note={team ? 'Wants to join' : r.project ? `Invites you to ${r.project}` : 'Invites you to their team'} />
              {r.message && <p>{r.message}</p>}
              <div className="tm-row">
                <button type="button" className="tm-btn is-main" onClick={() => answer(r, true)}>Accept</button>
                <button type="button" className="tm-btn" onClick={() => answer(r, false)}>Say no</button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="tm-soft">No replies yet. You’ll get a notification when someone replies.</p>)}
      {post.canRemove && <div><button type="button" className="tm-btn is-quiet" onClick={() => window.confirm('Remove this post?') && act(() => send(`/${post.id}`, 'DELETE'), 'Removed.')}>Remove post</button></div>}
    </li>
  );
}

// slug: a hackathon's posts. Without it: Project Hub's. onChange runs after the team may have changed.
export default function Teammates({ slug = '', onChange }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState({ text: '', error: false });

  const load = useCallback(() => apiRequest(`/teammates${slug ? `?hackathon=${encodeURIComponent(slug)}` : ''}`).then(setData), [slug]);
  useEffect(() => {
    if (user) load().catch((e) => setMsg({ text: e.message, error: true }));
  }, [user, load]);

  const act = async (work, done) => {
    let ok = true;
    try {
      await work();
      setMsg({ text: done, error: false });
    } catch (e) {
      ok = false;
      setMsg({ text: e.message, error: true });
    }
    await load().catch(() => {});
    if (ok) onChange?.();
    return ok;
  };

  if (!user) return <div className="tm"><p className="tm-soft">Sign in to see who is looking for a teammate.</p><div><Link to="/login" className="tm-btn is-main">Sign in</Link></div></div>;

  const mine = data?.posts.filter((p) => p.mine) || [];
  return (
    <div className="tm">
      <p className="tm-soft">{slug ? 'Join a team that needs someone, or find someone for yours. Posts close when the team is full or registration ends.' : 'Join a project that needs someone, or find someone for yours. Posts close when the team is full, or after 30 days.'}</p>
      {msg.text && <p className={msg.error ? 'tm-error' : 'tm-ok'} role={msg.error ? 'alert' : 'status'}>{msg.text}</p>}
      {!data && !msg.error && <p className="tm-soft">Loading…</p>}
      {data?.can && <Write key={data.can} slug={slug} data={data} mine={mine} act={act} />}
      {data?.posts.length === 0 && <p className="tm-soft">Nobody has posted yet.</p>}
      <ul className="tm-list">
        {[...mine, ...(data?.posts.filter((p) => !p.mine) || [])].map((p) => <Post key={p.id} post={p} slug={slug} projects={data.projects} act={act} />)}
      </ul>
    </div>
  );
}
