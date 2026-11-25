import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import ProfileAvatar from './ProfileAvatar';
import '../css/ProfilePhotoModal.css';

export default function ProfilePhotoModal({
  open,
  onClose,
  user,
  onUpdate,
  onDelete,
  busy = false,
}) {
  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, busy, onClose]);

  if (!open) return null;

  const name = user?.name || 'Member';
  const hasPhoto = Boolean(user?.profileImage?.url);

  return createPortal(
    <div
      className="profile-photo-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-photo-modal-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="profile-photo-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="profile-photo-modal-header">
          <h2 id="profile-photo-modal-title">Profile photo</h2>
          <button
            type="button"
            className="profile-photo-modal-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Close profile photo dialog"
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>

        <div className="profile-photo-modal-body">
          <div className="profile-photo-modal-preview">
            <ProfileAvatar
              user={user}
              name={name}
              alt={name}
              fallback={name.charAt(0).toUpperCase()}
              imgClassName="profile-photo-modal-img"
              fallbackClassName="profile-photo-modal-fallback"
            />
          </div>
        </div>

        <div className="profile-photo-modal-footer">
          <button
            type="button"
            className="profile-photo-modal-action"
            onClick={onUpdate}
            disabled={busy}
          >
            <i className="bi bi-camera" aria-hidden="true" />
            <span>Update</span>
          </button>

          <button
            type="button"
            className="profile-photo-modal-action is-delete"
            onClick={onDelete}
            disabled={busy || !hasPhoto}
            title={hasPhoto ? 'Delete profile photo' : 'No profile photo to delete'}
          >
            <i className={`bi ${busy ? 'bi-hourglass-split' : 'bi-trash'}`} aria-hidden="true" />
            <span>{busy ? 'Deleting...' : 'Delete'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
