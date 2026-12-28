import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useNotice } from '../context/NoticeContext';
import { apiRequest } from '../lib/api';
import { siteOrigin } from '../lib/platform';
import { portfolioPath } from '../lib/portfolio';
import '../css/PortfolioSettings.css';

const SECTIONS = [
  ['photo', 'Photo'],
  ['bio', 'Bio'],
  ['skills', 'Skills'],
  ['links', 'GitHub, LinkedIn and other links'],
  ['projects', 'Projects'],
  ['certificates', 'Event certificates'],
  ['badges', 'Badges'],
  ['achievements', 'Achievements'],
];

function Switch({ icon, title, text, checked, onChange, disabled }) {
  return (
    <label className="email-preference-row">
      <span className="email-preference-icon" aria-hidden="true"><i className={`bi ${icon}`} /></span>
      <span className="email-preference-copy"><strong>{title}</strong><small>{text}</small></span>
      <span className="email-preference-switch">
        <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled} />
        <span aria-hidden="true" />
      </span>
    </label>
  );
}

// Profile: the member's public page at /p/<username>. Each change is saved at once.
// focus: they came here for this card, so bring it into view.
export default function PortfolioSettings({ open = false, onToggle, focus = false }) {
  const { showNotice } = useNotice();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const card = useRef(null);
  const latest = useRef(null); // what is on screen, for the next tap
  const saved = useRef(null); // what the server has
  const waiting = useRef(0);
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    let gone = false;
    apiRequest('/portfolio/me')
      .then((r) => { if (!gone) { latest.current = r; saved.current = r; setData(r); } })
      .catch((e) => { if (!gone) setError(e.message || 'Could not load your portfolio settings.'); });
    return () => { gone = true; };
  }, []);

  const ready = Boolean(data) || Boolean(error);
  useEffect(() => {
    if (focus && ready) card.current?.scrollIntoView({ block: 'start' });
  }, [focus, ready]);

  // Quick taps are saved one after another. The last answer is what counts, and
  // after a failure the settings are read again.
  const save = (change, shown) => {
    const next = { ...latest.current, ...shown };
    latest.current = next;
    setData(next);
    waiting.current += 1;
    queue.current = queue.current.then(async () => {
      let answer;
      try {
        answer = await apiRequest('/portfolio/me', { method: 'PUT', body: JSON.stringify(change) });
      } catch (e) {
        showNotice({ tone: 'error', kicker: 'Public portfolio', title: 'Couldn’t save that', message: e.message || 'Try again.' });
        answer = await apiRequest('/portfolio/me').catch(() => null);
      }
      waiting.current -= 1;
      if (answer) saved.current = answer;
      if (waiting.current === 0) {
        latest.current = saved.current;
        setData(saved.current);
      }
    });
  };

  const setFlag = (key) => { const value = !latest.current[key]; save({ [key]: value }, { [key]: value }); };
  const setSection = (key) => {
    const { sections } = latest.current;
    save({ sections: { [key]: !sections[key] } }, { sections: { ...sections, [key]: !sections[key] } });
  };
  const setProject = (id) => {
    const { projects: now, maxProjects } = latest.current;
    const projects = now.includes(id) ? now.filter((p) => p !== id) : [...now, id];
    if (projects.length <= maxProjects) save({ projects }, { projects, automatic: false });
  };

  const path = data?.username ? portfolioPath(data.username) : '';
  const url = `${siteOrigin()}${path}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showNotice({ tone: 'error', kicker: 'Public portfolio', title: 'Couldn’t copy the link', message: url });
    }
  };

  return (
    <section ref={card} className={`profile-section-card email-preferences-card pfs-card ${open ? 'is-expanded' : ''}`}>
      <button type="button" className="profile-section-heading profile-section-toggle" onClick={onToggle} aria-expanded={open}>
        <span className="profile-section-toggle-copy">
          <span className="profile-section-toggle-title">Public portfolio</span>
          <span className="profile-section-toggle-sub">{data?.on ? 'On. Anyone with your link can open it.' : 'One page about your work, for recruiters and anyone without an account.'}</span>
        </span>
        <span className="profile-section-toggle-actions">
          <span className="profile-section-icon"><i className="bi bi-person-vcard" /></span>
          <i className={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
        </span>
      </button>

      {open && error && <p className="email-preferences-feedback is-error" role="alert">{error}</p>}
      {open && !data && !error && <p className="pfs-soft" role="status">Loading…</p>}
      {open && data && (
        <div className="pfs-body">
          <Switch
            icon="bi-globe2"
            title="Show my portfolio to anyone with the link"
            text={data.username ? 'Turn it off at any time and the link stops working at once.' : 'Your link needs a username. Add one to your profile first.'}
            checked={data.on}
            onChange={() => setFlag('on')}
            disabled={!data.username}
          />
          {path && (
            <div className="pfs-link">
              {data.on ? <span>{url.replace(/^https?:\/\//, '')}</span> : <span className="pfs-soft">See how it looks before you turn it on.</span>}
              {data.on && <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>}
              <Link to={path}>{data.on ? 'Open' : 'Preview'}</Link>
            </div>
          )}

          <fieldset>
            <legend>What it shows</legend>
            <p className="pfs-soft">Your name, college, department and graduation year are always there. Your phone, email, date of birth, gender and city never are.</p>
            <div className="pfs-checks">
              {SECTIONS.map(([key, label]) => (
                <label key={key}><input type="checkbox" checked={data.sections[key]} onChange={() => setSection(key)} /> {label}</label>
              ))}
            </div>
          </fieldset>

          {data.sections.projects && (
            <fieldset>
              <legend>Projects</legend>
              {data.choices.length === 0 ? (
                <p className="pfs-soft">Projects you publish in the Project Hub appear here.</p>
              ) : (
                <>
                  <p className="pfs-soft">
                    {data.automatic
                      ? `Up to ${data.maxProjects} are chosen for you, your own first. Tick or untick to choose yourself.`
                      : `${data.projects.length} of ${data.maxProjects} chosen. They appear in the order you tick them.`}
                  </p>
                  <div className="pfs-checks is-list">
                    {data.choices.map((p) => {
                      const on = data.projects.includes(p.id);
                      return (
                        <label key={p.id}>
                          <input type="checkbox" checked={on} disabled={!on && data.projects.length >= data.maxProjects} onChange={() => setProject(p.id)} />
                          <span>{p.title}{!p.own && <small> (you helped)</small>}</span>
                        </label>
                      );
                    })}
                  </div>
                  {!data.automatic && <button type="button" className="pfs-reset" onClick={() => save({ projects: null }, {})}>Choose for me again</button>}
                </>
              )}
            </fieldset>
          )}

          <Switch
            icon="bi-search"
            title="Let Google list it"
            text="While this is off, search engines are asked to leave your page out of their results."
            checked={data.indexable}
            onChange={() => setFlag('indexable')}
          />
        </div>
      )}
    </section>
  );
}
