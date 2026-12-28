// A logo or signature made small enough to be kept with a certificate's design
// (server/utils/certificateDesign.js), as a data URL that keeps clear backgrounds.
const MAX = 22000;

export async function smallPicture(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => { throw new Error('That file isn’t a picture that can be used.'); });
    const canvas = document.createElement('canvas');
    for (let box = 640; box >= 120; box *= 0.82) {
      const k = Math.min(1, box / image.width, box / 2 / image.height);
      canvas.width = Math.max(1, Math.round(image.width * k));
      canvas.height = Math.max(1, Math.round(image.height * k));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/webp', 0.85); // PNG in browsers that can't write WebP
      if (data.length <= MAX) return data;
    }
    throw new Error('That picture has too much detail. Try a simpler one.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
