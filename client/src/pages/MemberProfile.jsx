import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useNotice } from '../context/NoticeContext';
import { apiRequest } from '../lib/api';
import Navbar from '../components/Navbar';
import BadgeStrip from '../components/BadgeStrip';
import EventCertificates from '../components/EventCertificates';
import CodingStats from '../components/CodingStats';
import ProfileAvatar from '../components/ProfileAvatar';
import { dayAndMonth } from '../lib/birthday';
import { photoUrlOf } from '../lib/avatar';
import ProjectCard from '../components/ProjectCard';
import '../css/Profile.css';
import '../css/MemberProfile.css';
import { siteOrigin } from '../lib/platform';

const CODING_ICONS = {
  GitHub: 'bi-github',
  LeetCode: 'bi-code-square',
  Codeforces: 'bi-bar-chart-line',
  CodeChef: 'bi-cup-hot',
  AtCoder: 'bi-trophy',
  GeeksforGeeks: 'bi-journal-code',
  HackerRank: 'bi-award',
};

function skillLevelClass(level = '') {
  const key = level.toLowerCase();
  if (key.startsWith('begin')) return 'is-beginner';
  if (key.startsWith('adv')) return 'is-advanced';
  if (key.startsWith('exp')) return 'is-expert';
  return 'is-intermediate';
}

function openExternalLink(url) {
  if (!url) return '';
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function Section({ title, icon, className = '', children }) {
  return (
    <section className={`member-profile-section ${className}`.trim()}>
      <header className="member-profile-section-head">
        <span className="member-profile-section-icon" aria-hidden="true">
          <i className={`bi ${icon}`} />
        </span>
        <h2>{title}</h2>
      </header>
      {children}
    </section>
  );
}

function ChipList({ items, emptyText = 'Nothing added yet.' }) {
  if (!items?.length) {
    return <p className="member-profile-empty">{emptyText}</p>;
  }

  return (
    <div className="member-profile-chips">
      {items.map((item, index) => (
        <span key={`${item}-${index}`}>{item}</span>
      ))}
    </div>
  );
}

export default function MemberProfile({
  profileUsername,
  embedded = false,
  onReturn,
}) {
  const { username: routeUsername } = useParams();
  const location = useLocation();
  const username = profileUsername || routeUsername;

  const { showNotice } = useNotice();
  const [member, setMember] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [photoOpen, setPhotoOpen] = useState(false);
  const profileMatchesRoute =
    member?.username?.toLowerCase() === username?.toLowerCase();

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const fetchMember = async () => {
      try {
        setLoading(true);
        setError('');
        setMember(null);

        const response = await apiRequest(
          `/users/profile/${encodeURIComponent(username)}`,
          { signal: controller.signal }
        );

        if (active) {
          setMember(response.member);
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to load this profile.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchMember();

    return () => {
      active = false;
      controller.abort();
    };
  }, [username]);

  const profilePhotoUrl = photoUrlOf(member);

  useEffect(() => {
    if (!photoOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setPhotoOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [photoOpen]);

  const joinedDate = member?.createdAt
    ? new Date(member.createdAt).toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      })
    : '';

  const shareProfile = async () => {
    const profileUrl = `${siteOrigin()}/user/${encodeURIComponent(username)}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: `${member.name} on CodeSphere`,
          text: `View ${member.name}'s CodeSphere profile`,
          url: profileUrl,
        });
        showNotice({
          tone: 'success',
          kicker: 'Profile share',
          title: 'Profile shared',
          message: `${member.name}'s profile is ready to share.`,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(profileUrl);
        showNotice({
          tone: 'success',
          kicker: 'Profile share',
          title: 'Profile link copied',
          message: 'The link to this profile is on your clipboard.',
        });
      } else {
        window.prompt('Copy this profile link:', profileUrl);
        showNotice({
          tone: 'info',
          kicker: 'Profile share',
          title: 'Copy the profile link',
          message: 'Your browser could not copy automatically. Copy the link to share this profile.',
        });
      }
    } catch (shareError) {
      if (shareError.name !== 'AbortError') {
        showNotice({
          tone: 'error',
          kicker: 'Profile share failed',
          title: 'Could not share this profile',
          message: 'Please try again or copy the profile link from your browser.',
        });
      }
    }
  };

  const skills = member
    ? (member.skillDetails?.length
        ? member.skillDetails.map((skill) =>
            typeof skill === 'string' ? { name: skill, level: '' } : skill
          )
        : (member.skills || []).map((skill) =>
            typeof skill === 'string' ? { name: skill, level: '' } : skill
          )
      ).filter((skill) => skill?.name)
    : [];

  const codingProfiles = member?.codingProfiles || [];
  const projects = member?.projects || [];
  const achievements = member?.achievements || [];
  const socialLinks = member
    ? [
        member.github && { key: 'github', href: member.github, icon: 'bi-github', label: 'GitHub' },
        member.linkedin && { key: 'linkedin', href: member.linkedin, icon: 'bi-linkedin', label: 'LinkedIn' },
        member.portfolio && { key: 'portfolio', href: member.portfolio, icon: 'bi-globe2', label: 'Portfolio' },
      ].filter(Boolean)
    : [];

  const backTarget =
    location.state?.from === '/user/discover' ? '/user/discover' : '/user';
  const backLabel =
    location.state?.from === '/user/discover' ? 'Back to Search' : 'Back to Dashboard';

  return (
    <div className={`member-profile-page${embedded ? ' dashboard-member-profile-embedded' : ''}`}>
      {!embedded && <Navbar />}

      <main className="member-profile-container">
        {!embedded && (
          <Link to={backTarget} className="member-profile-back">
            <i
              className={`bi ${
                location.state?.from === '/user/discover'
                  ? 'bi-arrow-left'
                  : 'bi-grid-1x2'
              }`}
              aria-hidden="true"
            />
            {backLabel}
          </Link>
        )}

        {loading || (!error && !profileMatchesRoute) ? (
          <div className="member-profile-state">
            <div className="member-profile-spinner" />
            <p>Loading member profile...</p>
          </div>
        ) : error || !member ? (
          <div className="member-profile-state">
            <div className="member-profile-error-icon">!</div>
            <h2>Profile unavailable</h2>
            <p>
              {error ||
                'This profile does not exist or is not available to you.'}
            </p>
            {embedded && onReturn ? (
              <button
                type="button"
                className="member-profile-home-button"
                onClick={onReturn}
              >
                Back to my profile
              </button>
            ) : (
              <Link to={backTarget} className="member-profile-home-button">
                {backLabel}
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className="student-profile-layout member-profile-layout">
              <aside className="student-profile-sidebar member-profile-sidebar">
                <section className="profile-sidebar-card student-identity-card">
                  <div className="student-avatar-wrap">
                    {profilePhotoUrl ? (
                      <button
                        type="button"
                        className="member-profile-avatar is-clickable"
                        onClick={() => setPhotoOpen(true)}
                        aria-label={`View ${member.name}'s profile photo`}
                      >
                        <ProfileAvatar user={member} name={member.name} alt={member.name} />
                      </button>
                    ) : (
                      <div className="member-profile-avatar">
                        <ProfileAvatar user={member} name={member.name} alt={member.name} />
                      </div>
                    )}
                  </div>

                  <div className="student-identity-body">
                    <h2>{member.name}</h2>
                    {member.username && <p>@{member.username}</p>}
                    {[member.degree, member.department].filter(Boolean).length > 0 && (
                      <p className="member-profile-headline">
                        {[member.degree, member.department].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="student-identity-public-wrap member-profile-actions-row">
                    {socialLinks.length > 0 && (
                      <div className="member-profile-social member-profile-social--sidebar">
                        {socialLinks.map((link) => (
                          <a
                            key={link.key}
                            href={openExternalLink(link.href)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={link.label}
                            title={link.label}
                            className="member-profile-social-link"
                          >
                            <i className={`bi ${link.icon}`} aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    )}
                    <button
                      className="student-identity-public-link"
                      type="button"
                      onClick={shareProfile}
                      aria-label={`Share ${member.name}'s public profile`}
                    >
                      <i className="bi bi-share" aria-hidden="true" /> Share profile
                    </button>
                  </div>

                  {codingProfiles.length > 0 && (
                    <div className="member-profile-connect-inline">
                      <div className="member-profile-link-list">
                        {codingProfiles.map((profile) => (
                          <a
                            key={`${profile.platform}-${profile.url}`}
                            href={openExternalLink(profile.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <i
                              className={`bi ${
                                CODING_ICONS[profile.platform] || 'bi-code-slash'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{profile.platform}</span>
                            <i className="bi bi-arrow-up-right" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <BadgeStrip username={member.username} />

                  {member.birthday && (
                    <div className="student-identity-footer">
                      <span><i className="bi bi-cake2" aria-hidden="true" /> Birthday</span>
                      <strong>{dayAndMonth(member.birthday)}</strong>
                    </div>
                  )}

                  {joinedDate && (
                    <div className="student-identity-footer">
                      <span><i className="bi bi-calendar3" aria-hidden="true" /> Member since</span>
                      <strong>{joinedDate}</strong>
                    </div>
                  )}
                </section>

                <Section title="About" icon="bi-person-lines-fill">
                  <p className="member-profile-bio">
                    {member.bio || 'This member has not added a bio yet.'}
                  </p>
                </Section>

                {skills.length > 0 && (
                  <Section title="Skills" icon="bi-stars">
                    <div className="member-profile-skill-list">
                      {skills.map((skill, index) => (
                        <span
                          className={`member-profile-skill ${skillLevelClass(skill.level)}`}
                          key={`${skill.name}-${index}`}
                          title={skill.level ? `${skill.name} · ${skill.level}` : skill.name}
                        >
                          <i className="member-profile-skill-dot" aria-hidden="true" />
                          <span className="member-profile-skill-name">{skill.name}</span>
                          {skill.level && (
                            <span className="member-profile-skill-level">{skill.level}</span>
                          )}
                        </span>
                      ))}
                    </div>
                  </Section>
                )}
              </aside>

              <div className="member-profile-main">

                <CodingStats username={member.username} />

                <EventCertificates
                  username={member.username}
                  wrap={(list) => <Section title="Event certificates" icon="bi-patch-check">{list}</Section>}
                />

                <Section title="Academic information" icon="bi-mortarboard-fill">
                  <div className="member-profile-facts">
                    <div className="member-profile-fact">
                      <i className="bi bi-building" aria-hidden="true" />
                      <div>
                        <span>College / Institution</span>
                        <strong>{member.collegeName || 'Not added'}</strong>
                      </div>
                    </div>

                    <div className="member-profile-fact">
                      <i className="bi bi-diagram-3" aria-hidden="true" />
                      <div>
                        <span>Department / Branch</span>
                        <strong>{member.department || 'Not added'}</strong>
                      </div>
                    </div>

                    <div className="member-profile-fact">
                      <i className="bi bi-book" aria-hidden="true" />
                      <div>
                        <span>Degree</span>
                        <strong>{member.degree || 'Not added'}</strong>
                      </div>
                    </div>

                    <div className="member-profile-fact">
                      <i className="bi bi-calendar-check" aria-hidden="true" />
                      <div>
                        <span>{['Alumni', 'Graduated'].includes(member.yearOfStudy) ? 'Member' : 'Year of study'}</span>
                        <strong>{member.yearOfStudy || 'Not added'}</strong>
                      </div>
                    </div>

                    <div className="member-profile-fact">
                      <i className="bi bi-award" aria-hidden="true" />
                      <div>
                        <span>{['Alumni', 'Graduated'].includes(member.yearOfStudy) ? 'Graduated' : 'Expected graduation'}</span>
                        <strong>{member.graduationYear || 'Not added'}</strong>
                      </div>
                    </div>
                  </div>
                </Section>

                {achievements.length > 0 && (
                  <Section title="Achievements & certifications" icon="bi-trophy-fill">
                    <div className="member-profile-achievement-list">
                      {achievements.map((achievement, index) => (
                        <article
                          className="member-profile-achievement"
                          key={`${achievement.title}-${index}`}
                        >
                          <span className="member-profile-achievement-icon" aria-hidden="true">
                            <i className="bi bi-trophy-fill" />
                          </span>
                          <div className="member-profile-achievement-copy">
                            <h4>{achievement.title}</h4>
                            <p>
                              {[achievement.category, achievement.issuer, achievement.year]
                                .filter(Boolean)
                                .join(' · ') || 'Achievement'}
                            </p>
                          </div>
                          {achievement.link && (
                            <div className="member-profile-achievement-actions">
                              <a
                                className="member-profile-achievement-link"
                                href={openExternalLink(achievement.link)}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                View <i className="bi bi-arrow-up-right" aria-hidden="true" />
                              </a>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  </Section>
                )}
              </div>

              {projects.length > 0 && (
                <div style={{ gridColumn: '1 / -1', width: '100%' }}>
                  <Section title="Projects" icon="bi-kanban">
                    <div className="ph-grid member-profile-ph-grid">
                      {projects.map((project) => (
                        <ProjectCard key={project.id || project._id || project.slug} p={project} />
                      ))}
                    </div>
                  </Section>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {photoOpen && profilePhotoUrl && (
        <div
          className="member-photo-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${member.name}'s profile photo`}
          onClick={() => setPhotoOpen(false)}
        >
          <div
            className="member-photo-lightbox-bar"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="member-photo-lightbox-user">
              <strong>{member.name}</strong>
              {member.username && <span>@{member.username}</span>}
            </div>
            <button
              type="button"
              className="member-photo-lightbox-close"
              onClick={() => setPhotoOpen(false)}
              aria-label="Close profile photo"
            >
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          </div>
          <div
            className="member-photo-lightbox-stage"
            onClick={(event) => event.stopPropagation()}
          >
            <img src={profilePhotoUrl} alt={member.name} />
          </div>
        </div>
      )}
    </div>
  );
}
