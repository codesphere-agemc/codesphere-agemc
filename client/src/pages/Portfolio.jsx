import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import logo from '../assets/logo.webp';
import ProfileAvatar from '../components/ProfileAvatar';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { certificatePath } from '../lib/certificateLink';
import { isApp, siteOrigin } from '../lib/platform';
import { PORTFOLIO_SETTINGS, portfolioPath } from '../lib/portfolio';
import { useSeo } from '../lib/seo';
import { shareLink } from '../lib/share';
import '../css/Portfolio.css';

const LEVELS = ['Advanced', 'Intermediate', 'Beginner', ''];
const ICONS = { GitHub: 'bi-github', LinkedIn: 'bi-linkedin', Website: 'bi-globe2' };
const shortUrl = (url) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
const monthOf = (date) => new Date(date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'long', year: 'numeric' });

// Another site: a new tab, and no say over this one.
const Out = ({ href, children, ...rest }) => <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>{children}</a>;

function Section({ title, className = '', children }) {
  return <section className={`pf-section ${className}`}><h2>{title}</h2>{children}</section>;
}

function OwnerBar({ on }) {
  return (
    <div className="pf-owner">
      <p>{on ? 'This is your public portfolio. Anyone with the link can open it.' : 'Only you can see this. Your portfolio is off, so the link doesn’t work for anyone else yet.'}</p>
      <Link to={PORTFOLIO_SETTINGS}>{on ? 'Change what it shows' : 'Turn it on'}</Link>
    </div>
  );
}

function Sheet({ page }) {
  const { name, skills, projects, badges, certificates, achievements } = page;
  const study = [page.degree, page.department].filter(Boolean).join(', ');
  const levels = LEVELS.map((level) => ({ level, names: skills.filter((s) => s.level === level).map((s) => s.name) })).filter((l) => l.names.length);
  const hasSide = levels.length > 0 || certificates.length > 0 || badges.length > 0;
  const hasMain = Boolean(page.bio) || projects.length > 0 || achievements.length > 0;

  return (
    <article className="pf-sheet">
      <header className="pf-head">
        {page.photo && <ProfileAvatar src={page.photo} name={name} alt={name} className="pf-photo" />}
        <div>
          <h1>{name}</h1>
          {study && <p className="pf-study">{study}</p>}
          <p className="pf-college">{[page.college, page.graduationYear && `Class of ${page.graduationYear}`].filter(Boolean).join(' · ')}</p>
        </div>
        {page.links.length > 0 && (
          <ul className="pf-links">
            {page.links.map((l) => (
              <li key={l.url}><Out href={l.url} aria-label={`${l.label}: ${shortUrl(l.url)}`}><i className={`bi ${ICONS[l.label] || 'bi-code-slash'}`} aria-hidden="true" />{shortUrl(l.url)}</Out></li>
            ))}
          </ul>
        )}
      </header>

      <div className={`pf-body ${hasSide && hasMain ? '' : 'is-single'}`}>
        {hasMain && (
          <div className="pf-main">
            {page.bio && <Section title="About"><p className="pf-bio">{page.bio}</p></Section>}
            {projects.length > 0 && (
              <Section title="Projects">
                <ul className="pf-projects">
                  {projects.map((p) => (
                    <li key={p.id}>
                      {p.cover && <img src={p.cover} alt="" loading="lazy" onError={(e) => { e.currentTarget.hidden = true; }} />}
                      <div>
                        <h3>{p.title}</h3>
                        {!p.own && <p className="pf-role">{p.role || 'Contributor'}</p>}
                        {p.summary && <p>{p.summary}</p>}
                        {p.techStack.length > 0 && <p className="pf-tech">{p.techStack.join(', ')}</p>}
                        {(p.demoUrl || p.githubUrl) && (
                          <p className="pf-project-links">
                            {p.demoUrl && <Out href={p.demoUrl} aria-label={`${p.title}: live demo`}><span className="pf-screen">Live demo</span><span className="pf-paper">{shortUrl(p.demoUrl)}</span></Out>}
                            {p.githubUrl && <Out href={p.githubUrl} aria-label={`${p.title}: code on GitHub`}><span className="pf-screen">Code</span><span className="pf-paper">{shortUrl(p.githubUrl)}</span></Out>}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {achievements.length > 0 && (
              <Section title="Achievements">
                <ul className="pf-list">
                  {achievements.map((a, i) => (
                    <li key={`${a.title}-${i}`}>
                      <strong>{a.link ? <Out href={a.link}>{a.title}</Out> : a.title}</strong>
                      {(a.issuer || a.year) && <span>{[a.issuer, a.year].filter(Boolean).join(', ')}</span>}
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        )}
        {hasSide && (
          <div className="pf-side">
            {levels.length > 0 && (
              <Section title="Skills">
                <dl className="pf-skills">
                  {levels.map(({ level, names }) => <div key={level}>{level && <dt>{level}</dt>}<dd>{names.join(', ')}</dd></div>)}
                </dl>
              </Section>
            )}
            {certificates.length > 0 && (
              <Section title="Certificates">
                <ul className="pf-list">
                  {certificates.map((c) => (
                    <li key={c.code}>
                      <strong>{c.title}</strong>
                      <span>{[c.award, monthOf(c.date)].filter(Boolean).join(', ')}</span>
                      <a href={`${siteOrigin()}${certificatePath(c.code)}`} aria-label={`Check the certificate for ${c.title}`}><span className="pf-screen">Check certificate</span><span className="pf-paper">{c.code}</span></a>
                    </li>
                  ))}
                </ul>
                <p className="pf-paper pf-check">Check a code at {shortUrl(siteOrigin())}/certificate/ followed by the code.</p>
              </Section>
            )}
            {badges.length > 0 && (
              <Section title="CodeSphere badges">
                <ul className="pf-badges">
                  {badges.map((b) => <li key={b.id}><span aria-hidden="true">{b.emoji}</span><span><strong>{b.name}</strong><small>{b.how}</small></span></li>)}
                </ul>
              </Section>
            )}
          </div>
        )}
      </div>
      {!hasMain && !hasSide && <p className="pf-empty">Nothing to show here yet.</p>}
      <p className="pf-paper pf-foot">{shortUrl(`${siteOrigin()}${portfolioPath(page.username)}`)}</p>
    </article>
  );
}

// /p/:username: what a member lets anyone see, without signing in. It is off until
// they turn it on in their profile; until then only they can open it.
export default function Portfolio() {
  const { username = '' } = useParams();
  const { user, token } = useAuth();
  const wanted = username.toLowerCase();
  const isMine = Boolean(token) && user?.role === 'user' && user?.username?.toLowerCase() === wanted;
  const key = `${wanted}:${isMine}`;
  const [found, setFound] = useState(null); // { key, page } or { key, error }
  const [said, setSaid] = useState('');
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let gone = false;
    apiRequest(isMine ? '/portfolio/me/preview' : `/portfolio/${encodeURIComponent(wanted)}`)
      .then((page) => { if (!gone) setFound({ key, page }); })
      .catch((error) => { if (!gone) setFound({ key, error }); });
    return () => { gone = true; };
  }, [wanted, isMine, key, tries]);

  const current = found?.key === key ? found : null;
  const page = current?.page;
  const missing = current?.error?.status === 404;
  useSeo({
    title: page ? page.name : 'Portfolio',
    path: portfolioPath(wanted),
    description: page ? page.bio || `${page.name}’s portfolio${page.college ? `, ${page.college}` : ''}.` : 'A CodeSphere member’s portfolio.',
    noindex: !page?.indexable,
  });

  const share = async () => {
    const result = await shareLink({ title: page.name, text: `${page.name} on CodeSphere`, path: portfolioPath(page.username) });
    if (result === 'copied') { setSaid('Link copied'); setTimeout(() => setSaid(''), 2500); }
  };

  return (
    <main className="pf-page">
      <div className="pf-top">
        <Link to="/" className="pf-logo"><img src={logo} alt="CodeSphere" /></Link>
        {page && (
          <div className="pf-actions">
            <span role="status">{said}</span>
            {page.on !== false && <button type="button" onClick={share}><i className="bi bi-share" aria-hidden="true" /> Share</button>}
            {/* The app's web view cannot print. */}
            {!isApp() && <button type="button" className="is-main" onClick={() => window.print()}><i className="bi bi-file-earmark-arrow-down" aria-hidden="true" /> Save as PDF</button>}
          </div>
        )}
      </div>
      {page && isMine && <OwnerBar on={page.on} />}
      {!current && <p className="pf-note" role="status">Opening the portfolio…</p>}
      {current?.error && (
        <div className="pf-note">
          <h1>{missing ? 'No portfolio here' : 'That didn’t load'}</h1>
          <p>{missing ? 'Check the link. The member may also have turned their portfolio off.' : current.error.message}</p>
          {!missing && <button type="button" onClick={() => { setFound(null); setTries((n) => n + 1); }}>Try again</button>}
        </div>
      )}
      {page && <Sheet page={page} />}
    </main>
  );
}
