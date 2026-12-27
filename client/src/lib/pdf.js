// A one-page A4 landscape PDF holding one JPEG, for printing a certificate.
// Small enough to write by hand, so the site needs no PDF library.
const PAGE = [841.89, 595.28]; // A4 in points

export async function imagePdf(jpeg, width, height, title) {
  const text = new TextEncoder();
  const parts = [];
  const offsets = [];
  let at = 0;
  const add = (part) => {
    const bytes = typeof part === 'string' ? text.encode(part) : part;
    parts.push(bytes);
    at += bytes.length;
  };
  const object = (body, data) => {
    offsets.push(at);
    add(`${offsets.length} 0 obj\n${body}\n`);
    if (data) { add('stream\n'); add(data); add('\nendstream\n'); }
    add('endobj\n');
  };
  // UTF-16 as hex, so a title works in any alphabet.
  const hex = Array.from(title, (_, i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join('');
  const image = new Uint8Array(await jpeg.arrayBuffer());
  const draw = text.encode(`q ${PAGE[0]} 0 0 ${PAGE[1]} 0 0 cm /Im Do Q`);

  add('%PDF-1.4\n');
  add(new Uint8Array([37, 226, 227, 207, 211, 10])); // marks the file as binary
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.join(' ')}] /Resources << /XObject << /Im 5 0 R >> >> /Contents 4 0 R >>`);
  object(`<< /Length ${draw.length} >>`, draw);
  object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>`, image);
  object(`<< /Title <FEFF${hex}> /Creator (CodeSphere) >>`);
  const table = at;
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
