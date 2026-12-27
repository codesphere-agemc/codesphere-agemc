import { isApp, siteOrigin } from './platform';
import { saveFile } from './saveFile';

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

// Share a picture with a message. Computers without a share sheet save it.
// Returns 'shared', 'saved' or '' (closed).
export async function sharePicture(file, { title, text, path }) {
  const message = `${text} ${siteOrigin()}${path}`;
  if (isApp()) {
    try {
      await saveFile(file, file.name, message); // opens Android's share sheet
      return 'shared';
    } catch {
      return '';
    }
  }
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ title, text: message, files: [file] });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return '';
    }
  }
  await saveFile(file, file.name);
  return 'saved';
}
