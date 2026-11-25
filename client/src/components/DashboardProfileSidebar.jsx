import { useState } from 'react';
import BadgeStrip from './BadgeStrip';
import ProfileAvatar from './ProfileAvatar';
import BadgeLeaderboard from './BadgeLeaderboard';
import ProfilePhotoModal from './ProfilePhotoModal';

export default function DashboardProfileSidebar({
  user,
  completion,
  photoInputRef,
  onPhotoChange,
  onPhotoDelete,
  // The single CodeSphere banner (client/public) used for every member.
  defaultBanner = '/default-profile-banner.webp',
  showBadges = false,
  showLeaderboard = false,
}) {
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(false);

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
    setDeletingPhoto(true);
    try {
      await onPhotoDelete();
      setPhotoModalOpen(false);
    } finally {
      setDeletingPhoto(false);
    }
  };

  return (
    <aside className="student-profile-sidebar">
      <section className="student-identity-card has-cover">
        <div
          className="student-cover"
          style={{ backgroundImage: `url("${encodeURI(defaultBanner)}")` }}
        />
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
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={onPhotoChange}
              />
              <button
                type="button"
                className="profile-image-upload-button profile-photo-upload-button"
                onClick={(event) => {
                  event.stopPropagation();
                  openPhotoModal();
                }}
                aria-label="Edit profile photo"
                title="Edit profile photo"
              >
                <i className="bi bi-camera" />
              </button>
            </>
          )}
        </div>

        <ProfilePhotoModal
          open={photoModalOpen}
          onClose={() => setPhotoModalOpen(false)}
          user={user}
          onUpdate={handleUpdateClick}
          onDelete={handleDeleteClick}
          busy={deletingPhoto}
        />

        <div className="student-identity-content">
          <h2>{name}</h2>
          {user?.email && <p>{user.email}</p>}
          {username && <p>@{username}</p>}
          {showBadges && <BadgeStrip />}
        </div>

        {joinedDate && (
          <div className="student-identity-footer">
            <span><i className="bi bi-calendar3" /> Member since</span>
            <strong>{joinedDate}</strong>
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
