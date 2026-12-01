export function photoUrlOf(source) {
  if (!source) return '';
  if (typeof source === 'string') return source;
  if (source.url) return source.url;
  if (source.profileImage) return photoUrlOf(source.profileImage);
  if (source.image) return photoUrlOf(source.image);
  if (source.avatarUrl) return source.avatarUrl;
  if (source.avatar) return source.avatar;
  return '';
}
