import { useState } from 'react';
import { Link } from 'react-router-dom';
import BadgeStrip from './BadgeStrip';
import ProfileAvatar from './ProfileAvatar';
import BadgeLeaderboard from './BadgeLeaderboard';
import ProfilePhotoModal from './ProfilePhotoModal';
import { portfolioPath } from '../lib/portfolio';

export default function DashboardProfileSidebar({
  user,
  completion,
  photoInputRef,
  onPhotoChange,
  onPhotoUpload,
  onPhotoDelete,
  // The single CodeSphere banner (client/public) used for every member.
  defaultBanner = '/default-profile-banner.webp',
  showBadges = false,
  meLayout = false,
  showLeaderboard = false,
  showCompleteButton = false,
}) {
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  const name = user?.name || 'Member';
  const username = user?.username;
  const canEditPhoto = Boolean(onPhotoChange) && photoInputRef != null;
  const joinedDate = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    })
    : '';

  const openPhotoModal = () => {
    if (canEditPhoto) setPhotoModalOpen(true);
  };

  const handleUpdateClick = () => {
    setPhotoModalOpen(false);
    photoInputRef.current?.click();
  };

  const handleDeleteClick = async () => {
    if (!onPhotoDelete) return;
    setPhotoBusy(true);
    try {
      await onPhotoDelete();
      setPhotoModalOpen(false);
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSaveEdited = async (file) => {
    if (!onPhotoUpload) return;
    setPhotoBusy(true);
    try {
      await onPhotoUpload(file);
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <aside className="student-profile-sidebar">
      <section className={`student-identity-card${meLayout ? ' is-me-layout' : ' has-cover'}`}>
        {!meLayout && (
          <div
            className="student-cover"
            style={{ backgroundImage: `url("${encodeURI(defaultBanner)}")` }}
          />
        )}
        <div className={meLayout ? 'student-identity-top-row' : undefined}>
          <div
            className={`student-avatar${canEditPhoto ? ' is-interactive' : ''}`}
            onClick={canEditPhoto ? openPhotoModal : undefined}
            onKeyDown={canEditPhoto ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openPhotoModal();
              }
            } : undefined}
            role={canEditPhoto ? 'button' : undefined}
            tabIndex={canEditPhoto ? 0 : undefined}
            aria-label={canEditPhoto ? 'View, update, or delete profile photo' : undefined}
          >
            <ProfileAvatar user={user} name={name} alt={name} fallback={name.charAt(0).toUpperCase()} />

            {canEditPhoto && (
              <>
                <span className="profile-photo-hover-overlay" aria-hidden="true">
                  <i className="bi bi-pencil-fill" />
                  <span>Edit</span>
                </span>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={onPhotoChange}
                />
              </>
            )}
          </div>

          <div className="student-identity-content">
            <h2>{name}</h2>
            {user?.email && <p>{user.email}</p>}
            {username && <p>@{username}</p>}
            {!meLayout && showBadges && <BadgeStrip />}
          </div>
        </div>

        <ProfilePhotoModal
          open={photoModalOpen}
          onClose={() => setPhotoModalOpen(false)}
          user={user}
          onUpdate={handleUpdateClick}
          onDelete={handleDeleteClick}
          onSaveEdited={onPhotoUpload ? handleSaveEdited : undefined}
          busy={photoBusy}
        />

        {joinedDate && (
          <div className="student-identity-footer">
            <span><i className="bi bi-calendar3" /> Member since</span>
            <strong>{joinedDate}</strong>
          </div>
        )}

        {username && (
          <div className="student-identity-public-wrap">
            <Link
              to={`/user/${encodeURIComponent(username)}`}
              className="student-identity-public-link"
            >
              <i className="bi bi-eye" aria-hidden="true" /> Profile View As
            </Link>
            <Link to={portfolioPath(username)} className="student-identity-public-link">
              <i className="bi bi-person-vcard" aria-hidden="true" /> Public portfolio
            </Link>
          </div>
        )}
      </section>

      {completion !== undefined && (
        <section className="profile-sidebar-card profile-completion-card">
          <h3>Profile completion</h3>

          <div className="profile-completion-top">
            <span>Complete your profile</span>
            <strong>{completion}%</strong>
          </div>

          <div
            className="profile-progress-track"
            role="progressbar"
            aria-valuenow={completion}
            aria-valuemin="0"
            aria-valuemax="100"
            aria-label="Profile completion"
          >
            <div
              className="profile-progress-fill"
              style={{ width: `${completion}%` }}
            />
          </div>

          <p>A complete profile helps the community discover your work.</p>

          {showCompleteButton && (
            <Link to="/user/me" className="profile-complete-action-button">
              Complete Profile <i className="bi bi-arrow-right" aria-hidden="true" />
            </Link>
          )}
        </section>
      )}

      {showLeaderboard && (
        <section className="profile-sidebar-card profile-sidebar-leaderboard-card">
          <BadgeLeaderboard />
        </section>
      )}
    </aside>
  );
}
