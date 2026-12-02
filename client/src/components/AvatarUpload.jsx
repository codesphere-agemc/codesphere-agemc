import { useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNotice } from '../context/NoticeContext';
import { apiRequest } from '../lib/api';
import ProfileAvatar from './ProfileAvatar';
import ProfilePhotoModal from './ProfilePhotoModal';

const hueOf = (name = '') => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

// The signed-in user's avatar. Click it to view, update, or delete the photo
// (works for every account, admins included). Shows a camera badge until
// a photo is set.
export default function AvatarUpload({ className = '' }) {
  const { user, updateUser } = useAuth();
  const { showNotice } = useNotice();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  if (!user) return null;

  const uploadFile = async (file) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showNotice({
        tone: 'error',
        kicker: 'Profile photo',
        title: 'Unsupported image format',
        message: 'Choose a JPEG, PNG or WebP image.',
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showNotice({
        tone: 'error',
        kicker: 'Profile photo',
        title: 'Image is too large',
        message: 'The photo must be 5 MB or smaller.',
      });
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append('profileImage', file, file.name);
      const { profileImage } = await apiRequest('/users/profile/image', { method: 'POST', body: form });
      updateUser({ profileImage });
    } catch (e) {
      showNotice({
        tone: 'error',
        kicker: 'Profile photo',
        title: "Couldn't upload your photo",
        message: e.message || 'Please try again with a different image.',
      });
    } finally {
      setBusy(false);
    }
  };

  const pick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    await uploadFile(file);
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await apiRequest('/users/profile/image', { method: 'DELETE' });
      updateUser({ profileImage: { url: '', fileId: '' } });
      setModalOpen(false);
      showNotice({
        tone: 'success',
        kicker: 'Profile photo',
        title: 'Profile photo removed',
        message: 'Your profile photo has been deleted.',
      });
    } catch (e) {
      showNotice({
        tone: 'error',
        kicker: 'Profile photo',
        title: "Couldn't delete your photo",
        message: e.message || 'Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const avatarUrl = user.profileImage?.url || '';
  const label = avatarUrl ? 'View, update, or delete profile photo' : 'Add a profile photo';
  return (
    <span className="avatar-upload">
      <button
        type="button"
        className={`${className} avatar-upload-btn ${avatarUrl ? 'has-photo' : ''}`}
        style={avatarUrl ? undefined : { '--hue': hueOf(user.name) }}
        onClick={() => setModalOpen(true)}
        disabled={busy}
        title={label}
        aria-label={label}
      >
        <ProfileAvatar user={user} name={user.name} />
        <span className="profile-photo-hover-overlay is-compact" aria-hidden="true">
          <i className={`bi ${busy ? 'bi-hourglass-split' : 'bi-pencil-fill'}`} />
        </span>
      </button>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
      <ProfilePhotoModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        user={user}
        onUpdate={() => {
          setModalOpen(false);
          inputRef.current?.click();
        }}
        onDelete={handleDelete}
        onSaveEdited={uploadFile}
        busy={busy}
      />
    </span>
  );
}
