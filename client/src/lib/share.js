import { isApp, siteOrigin } from './platform';

// Share a link: the phone's own share sheet where there is one, otherwise it is
// copied. Returns 'shared', 'copied' or '' (closed, or not possible).
export async function shareLink({ title, text, path }) {
  const url = `${siteOrigin()}${path}`;
  try {
    if (isApp()) {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title, text, url });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return 'shared';
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch {
    return '';
  }
}
