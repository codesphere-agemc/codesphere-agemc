// Public portfolio pages (/p/<username>): what a member lets anyone see without
// signing in. Phone, email, date of birth, gender and city are never read here.
const Portfolio = require('../models/Portfolio');
const { Project } = require('../models/Project');
const User = require('../models/User');
const UserBadge = require('../models/UserBadge');
const { badgesById } = require('./badges');
const { listOf } = require('./eventCertificates');

const MAX_PROJECTS = 6;
const MAX_BADGES = 8;
// Each section, and whether it shows until the member says otherwise.
const SECTIONS = { photo: true, bio: true, skills: true, links: true, projects: true, badges: true, certificates: true, achievements: false };
// This one would tell people when the member's birthday is.
const PRIVATE_BADGES = new Set(['birthday']);
const FIELDS = 'name username role collegeName degree department graduationYear profileImage.url bio github linkedin portfolio skills skillDetails codingProfiles achievements badgeShowcase';
const NOT_FOUND = { status: 404, message: 'There is no portfolio at this link.' };

const webLink = (value) => (/^https?:\/\/\S+$/i.test(String(value || '').trim()) ? String(value).trim() : '');

function settingsOf(row) {
  const saved = row?.sections || {};
  return {
    on: Boolean(row?.on),
    indexable: Boolean(row?.indexable),
    sections: Object.fromEntries(Object.entries(SECTIONS).map(([key, start]) => [key, saved[key] ?? start])),
    projects: row?.projects ? row.projects.map(String) : null,
  };
}
const readSettings = async (userId) => settingsOf(await Portfolio.findOne({ user: userId }).lean());

// Their published, public projects: the ones they own first, then the ones they helped with.
async function projectsOf(user) {
  const rows = await Project.find({
    $or: [{ owner: user._id }, { 'contributors.user': user._id }, ...(user.username ? [{ 'contributors.username': user.username }] : [])],
    status: 'published',
    visibility: 'public',
  }).select('title summary techStack cover screenshots demoUrl github.url owner contributors').sort({ featured: -1, publishedAt: -1, _id: -1 }).lean();
  const mine = (p) => String(p.owner) === String(user._id);
  return rows.map((p) => {
    const part = (p.contributors || []).find((c) => String(c.user || '') === String(user._id) || (user.username && c.username === user.username));
    return {
      id: String(p._id),
      title: p.title,
      summary: p.summary || '',
      techStack: (p.techStack || []).slice(0, 8),
      cover: webLink(p.cover?.url || p.screenshots?.[0]?.url),
      demoUrl: webLink(p.demoUrl),
      githubUrl: webLink(p.github?.url),
      own: mine(p),
      role: part?.role || '',
    };
  }).sort((a, b) => Number(b.own) - Number(a.own));
}

function pickProjects(all, chosen) {
  if (!chosen) return all.slice(0, MAX_PROJECTS);
  const byId = new Map(all.map((p) => [p.id, p]));
  return chosen.map((id) => byId.get(id)).filter(Boolean); // one that was unpublished drops out
}

// The badges pinned to their profile, then the newest. No dates.
async function badgesOf(user) {
  const earned = (await UserBadge.find({ user: user._id }).sort({ earnedAt: -1 }).select('badgeId').lean()).map((b) => b.badgeId);
  const pinned = (user.badgeShowcase || []).filter((id) => earned.includes(id));
  return [...new Set([...pinned, ...earned])]
    .filter((id) => badgesById.has(id) && !PRIVATE_BADGES.has(id))
    .slice(0, MAX_BADGES)
    .map((id) => { const { emoji, name, how } = badgesById.get(id); return { id, emoji, name, how }; });
}

const skillsOf = (user) => (user.skillDetails?.length
  ? user.skillDetails.map((s) => ({ name: s.name, level: s.level || '' }))
  : (user.skills || []).map((name) => ({ name, level: '' })));

const linksOf = (user) => [
  { label: 'GitHub', url: webLink(user.github) },
  { label: 'LinkedIn', url: webLink(user.linkedin) },
  { label: 'Website', url: webLink(user.portfolio) },
  ...(user.codingProfiles || []).map((p) => ({ label: p.platform, url: webLink(p.url) })),
].filter((link) => link.url);

const achievementsOf = (user) => [...(user.achievements || [])]
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  .map((a) => ({ title: a.title, issuer: a.issuer || '', year: a.year || '', link: webLink(a.link) }));

async function pageOf(user, settings) {
  const { sections } = settings;
  const [projects, badges, certificates] = await Promise.all([
    sections.projects ? projectsOf(user).then((all) => pickProjects(all, settings.projects)) : [],
    sections.badges ? badgesOf(user) : [],
    sections.certificates ? listOf(user._id).then((r) => r.certificates.map((c) => ({ code: c.code, title: c.title, award: c.award, date: c.date }))) : [],
  ]);
  return {
    name: user.name,
    username: user.username,
    college: user.collegeName || '',
    degree: user.degree || '',
    department: user.department || '',
    graduationYear: user.graduationYear || '',
    photo: sections.photo ? webLink(user.profileImage?.url) : '',
    bio: sections.bio ? user.bio || '' : '',
    skills: sections.skills ? skillsOf(user) : [],
    links: sections.links ? linksOf(user) : [],
    projects,
    badges,
    certificates,
    achievements: sections.achievements ? achievementsOf(user) : [],
    indexable: settings.on && settings.indexable,
  };
}

/** For anyone with the link. Off, and no such member, look the same. */
async function read(username) {
  const user = await User.findOne({ username: String(username || '').trim().toLowerCase(), role: 'user' }).select(FIELDS).lean();
  if (!user) return NOT_FOUND;
  const settings = await readSettings(user._id);
  return settings.on ? pageOf(user, settings) : NOT_FOUND;
}

/** The member's own page, also while it is off. */
async function preview(userId) {
  const [user, settings] = await Promise.all([User.findById(userId).select(FIELDS).lean(), readSettings(userId)]);
  return { ...(await pageOf(user, settings)), on: settings.on };
}

/** The settings, and the projects to choose from. */
async function mine(userId) {
  const [user, settings] = await Promise.all([User.findById(userId).select('username').lean(), readSettings(userId)]);
  const all = await projectsOf(user);
  return {
    ...settings,
    username: user.username || '',
    projects: pickProjects(all, settings.projects).map((p) => p.id),
    automatic: !settings.projects,
    choices: all.map(({ id, title, own }) => ({ id, title, own })),
    maxProjects: MAX_PROJECTS,
  };
}

/** Changes only what is sent: { on, indexable, sections: { bio: false }, projects: [ids] or null }. */
async function save(userId, body) {
  const { on, indexable, sections, projects } = body && typeof body === 'object' ? body : {};
  const bad = (message) => ({ status: 400, message });
  const set = {};
  for (const [key, value] of Object.entries({ on, indexable })) {
    if (value === undefined) continue;
    if (typeof value !== 'boolean') return bad('Choose on or off.');
    set[key] = value;
  }
  if (sections !== undefined) {
    if (!sections || typeof sections !== 'object' || !Object.entries(sections).every(([key, value]) => Object.hasOwn(SECTIONS, key) && typeof value === 'boolean')) return bad('That is not a section of the portfolio.');
    Object.entries(sections).forEach(([key, value]) => { set[`sections.${key}`] = value; });
  }
  const user = await User.findById(userId).select('username').lean();
  if (on && !user.username) return bad('Choose a username first. It is part of your link.');
  if (projects === null) set.projects = null;
  else if (projects !== undefined) {
    if (!Array.isArray(projects) || new Set(projects).size !== projects.length) return bad('Choose your projects from the list.');
    if (projects.length > MAX_PROJECTS) return bad(`Choose up to ${MAX_PROJECTS} projects.`);
    const allowed = new Set((await projectsOf(user)).map((p) => p.id));
    if (!projects.every((id) => allowed.has(id))) return bad('Choose your projects from the list.');
    set.projects = projects;
  }
  if (Object.keys(set).length) {
    const write = () => Portfolio.updateOne({ user: userId }, { $set: set }, { upsert: true });
    // Two first saves at once: the second finds the row the first one made.
    await write().catch((error) => { if (error.code === 11000) return write(); throw error; });
  }
  return mine(userId);
}

/** The pages whose members let search engines list them (for the sitemap). */
async function listed() {
  const rows = await Portfolio.find({ on: true, indexable: true }).populate({ path: 'user', select: 'username role' }).sort({ updatedAt: -1 }).limit(2000).lean();
  return { portfolios: rows.filter((r) => r.user?.username && r.user.role === 'user').map((r) => ({ username: r.user.username, updatedAt: r.updatedAt })) };
}

const forget = (userId) => Portfolio.deleteOne({ user: userId });

module.exports = { forget, listed, mine, preview, read, save };
