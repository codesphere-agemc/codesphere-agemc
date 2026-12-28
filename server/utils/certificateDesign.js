// The look and wording of one program's certificates. It is read when a
// certificate is opened, so a correction also reaches those already issued.
const CertificateDesign = require('../models/CertificateDesign');

const LAYOUTS = ['ticket', 'classic', 'banner'];
const MAX_SIGNATURES = 3;
// Four pictures and the text have to fit in one request of 100 KB.
const MAX_PICTURE = 22000;
const PICTURE = /^data:image\/(png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

const view = (d) => (d ? {
  layout: d.layout, accent: d.accent, heading: d.heading, title: d.title, text: d.text, logo: d.logo,
  signatures: (d.signatures || []).map(({ name, role, image }) => ({ name, role: role || '', image: image || '' })),
} : null);

const read = async (program) => view(await CertificateDesign.findOne({ program }).lean());

/** The last design saved for another program, without what belongs to that program only. */
async function previous(program) {
  const last = await CertificateDesign.findOne({ program: { $ne: program } }).sort({ updatedAt: -1 }).lean();
  return last && { ...view(last), title: '', text: '' };
}

const line = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const goodPicture = (value) => !value || (typeof value === 'string' && value.length <= MAX_PICTURE && PICTURE.test(value));

function check(body) {
  const signatures = Array.isArray(body.signatures) ? body.signatures : [];
  if (!LAYOUTS.includes(body.layout)) return { error: 'Choose a style.' };
  if (!/^#[0-9a-f]{6}$/i.test(String(body.accent))) return { error: 'Choose a colour.' };
  if (signatures.length > MAX_SIGNATURES) return { error: `Up to ${MAX_SIGNATURES} signatures fit.` };
  if (signatures.some((s) => !line(s?.name, 60))) return { error: 'Write the name for each signature, or remove it.' };
  if (![body.logo, ...signatures.map((s) => s.image)].every(goodPicture)) return { error: 'That picture can’t be used. Choose a smaller PNG or WebP picture.' };
  return {
    data: {
      layout: body.layout,
      accent: body.accent.toLowerCase(),
      heading: line(body.heading, 60),
      title: line(body.title, 120),
      text: line(body.text, 220),
      logo: body.logo || '',
      signatures: signatures.map((s) => ({ name: line(s.name, 60), role: line(s.role, 80), image: s.image || '' })),
    },
  };
}

async function save(program, body, adminId) {
  const { data, error } = check(body);
  if (error) return { error };
  await CertificateDesign.findOneAndUpdate({ program }, { $set: { ...data, updatedBy: adminId } }, { upsert: true });
  return {};
}

/** Program id -> its own title for certificates, for lists. */
async function titles(programs) {
  const rows = await CertificateDesign.find({ program: { $in: programs }, title: { $ne: '' } }).select('program title').lean();
  return new Map(rows.map((r) => [String(r.program), r.title]));
}

module.exports = { previous, read, save, titles };
