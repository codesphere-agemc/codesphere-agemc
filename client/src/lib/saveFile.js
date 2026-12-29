import { isApp } from './platform';

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

// Save a file: a normal download on the website; in the Android app (where
// downloads don't work) the file is written to the app's cache and opened in
// the share sheet, so it can be saved to Files, Drive, WhatsApp and so on.
export async function saveFile(blob, filename, text = '') {
  if (!isApp()) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);
  const { uri } = await Filesystem.writeFile({ path: filename, data: await toBase64(blob), directory: Directory.Cache });
  await Share.share({ title: filename, files: [uri], ...(text ? { text } : {}) });
}
