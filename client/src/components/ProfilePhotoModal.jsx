import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import ProfileAvatar from './ProfileAvatar';
import ProfilePhotoEditor from './ProfilePhotoEditor';
import '../css/ProfilePhotoModal.css';

export default function ProfilePhotoModal({
  open,
  onClose,
  user,
  onUpdate,
  onDelete,
  onSaveEdited,
  busy = false,
}) {
  const [editing, setEditing] = useState(false);

  const handleClose = () => {
    setEditing(false);
    onClose();
  };

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        setEditing(false);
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
  const photoUrl = user?.profileImage?.url || '';
  const hasPhoto = Boolean(photoUrl);
  const showEditor = editing && hasPhoto && Boolean(onSaveEdited);

  return createPortal(
    <div
      className="profile-photo-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-photo-modal-title"
      onClick={() => {
        if (!busy) handleClose();
      }}
    >
      <div
        className={`profile-photo-modal${showEditor ? ' is-editor' : ''}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="profile-photo-modal-header">
          <h2 id="profile-photo-modal-title">{showEditor ? 'Edit image' : 'Profile photo'}</h2>
          <button
            type="button"
            className="profile-photo-modal-close"
            onClick={handleClose}
            disabled={busy}
            aria-label="Close profile photo dialog"
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>

        {showEditor ? (
          <ProfilePhotoEditor
            imageUrl={photoUrl}
            onBack={() => setEditing(false)}
            onSave={async (file) => {
              await onSaveEdited(file);
              setEditing(false);
            }}
            busy={busy}
          />
        ) : (
          <>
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
              <div className="profile-photo-modal-footer-left">
                {onSaveEdited && (
                  <button
                    type="button"
                    className="profile-photo-modal-action"
                    onClick={() => setEditing(true)}
                    disabled={busy || !hasPhoto}
                    title={hasPhoto ? 'Crop, adjust, or rotate photo' : 'Upload a photo first to edit'}
                  >
                    <i className="bi bi-pencil" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                )}

                <button
                  type="button"
                  className="profile-photo-modal-action"
                  onClick={onUpdate}
                  disabled={busy}
                >
                  <i className="bi bi-camera" aria-hidden="true" />
                  <span>Update</span>
                </button>
              </div>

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
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
