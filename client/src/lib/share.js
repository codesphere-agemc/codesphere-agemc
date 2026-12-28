import { isApp, siteOrigin } from './platform';
import { saveFile } from './saveFile';

const enc = encodeURIComponent;

/** The places a link can be posted: [{ label, icon, href }]. */
export const shareTargets = ({ title, message, url }) => [
  { label: 'LinkedIn', icon: 'bi-linkedin', href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
  { label: 'WhatsApp', icon: 'bi-whatsapp', href: `https://wa.me/?text=${enc(`${message}\n${url}`)}` },
  { label: 'X', icon: 'bi-twitter-x', href: `https://twitter.com/intent/tweet?text=${enc(message)}&url=${enc(url)}` },
  { label: 'Threads', icon: 'bi-threads', href: `https://www.threads.net/intent/post?text=${enc(`${message}\n${url}`)}` },
  { label: 'Facebook', icon: 'bi-facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
  { label: 'Telegram', icon: 'bi-telegram', href: `https://t.me/share/url?url=${enc(url)}&text=${enc(message)}` },
  { label: 'Email', icon: 'bi-envelope', href: `mailto:?subject=${enc(title)}&body=${enc(`${message}\n\n${url}`)}` },
];

/** Opens LinkedIn's "Add licence or certification" form, already filled in. */
export function linkedinProfileUrl({ name, code, url, issuedAt }) {
  const [year, month] = new Date(issuedAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('-').map(Number);
  return `https://www.linkedin.com/profile/add?${new URLSearchParams({
    startTask: 'CERTIFICATION_NAME', name, organizationName: 'CodeSphere', issueYear: year, issueMonth: month, certUrl: url, certId: code,
  })}`;
}

/** Whether this device can hand a picture to other apps, such as Instagram. */
export const canSharePicture = () => isApp() || Boolean(navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }));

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
