// Public counts for the landing page's "Explore CodeSphere" section.
// GET /api/stats/landing — no sign-in needed; cached for 5 minutes.
const express = require('express');
const User = require('../models/User');
const Event = require('../models/Event');
const UserBadge = require('../models/UserBadge');
const DebugProgress = require('../models/DebugProgress');
const StudyGuide = require('../models/StudyGuide');
const { Project, GuidedProject } = require('../models/Project');
const { ForumThread } = require('../models/Forum');
const { ReverseChallenge } = require('../models/Reverse');
const { Hackathon, ExternalHackathon } = require('../models/Hackathon');
const { NewsDigest } = require('../models/News');

const router = express.Router();
const CACHE_MS = 5 * 60 * 1000;
let cached = null;

// One failing count shouldn't hide the rest.
const safe = (promise) => promise.catch(() => null);

router.get('/landing', async (req, res) => {
  if (cached && Date.now() - cached.at < CACHE_MS) return res.json(cached.body);
  const now = new Date();
  const [
    members, upcomingEvents, projects, guidedProjects, threads, challenges,
    hackathons, externalHackathons, guides, digests, badges, bugsSolved,
  ] = await Promise.all([
    safe(User.countDocuments({ role: 'user' })),
    safe(Event.countDocuments({ status: 'published', date: { $gte: now } })),
    safe(Project.countDocuments({ visibility: 'public' })),
    safe(GuidedProject.countDocuments({ status: 'published' })),
    safe(ForumThread.countDocuments({ status: 'visible' })),
    safe(ReverseChallenge.countDocuments({ status: 'published' })),
    safe(Hackathon.countDocuments({ status: 'published' })),
    safe(ExternalHackathon.countDocuments({ $or: [{ endsAt: { $gte: now } }, { endsAt: null }] })),
    safe(StudyGuide.countDocuments({ status: 'published' })),
    safe(NewsDigest.countDocuments({ status: 'published' })),
    safe(UserBadge.countDocuments({})),
    safe(DebugProgress.countDocuments({})),
  ]);

  const body = {
    success: true,
    stats: {
      members,
      upcomingEvents,
      projects,
      guidedProjects,
      threads,
      challenges,
      hackathons: (hackathons || 0) + (externalHackathons || 0),
      guides,
      digests,
      badges,
      bugsSolved,
    },
  };
  cached = { at: Date.now(), body };
  return res.json(body);
});

// GET /api/stats/recent: the latest things happening in the community
// (events, hackathons, recruitments/interviews, announcements, projects),
// newest first, for the "Recent updates" strip on the home page. Cached 5 min.
const { Recruitment } = require('../models/Recruitment');
const Announcement = require('../models/Announcement');
const Result = require('../models/Result');

let recentCache = null;
// Rebuilt at most every 2 minutes, so new posts show up quickly.
const RECENT_CACHE_MS = 2 * 60 * 1000;
const stripHtml = (html = '') => String(html).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const clip = (text = '', n = 120) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

// Questions (aptitude, reverse coding) are never listed one by one: each
// section gets a single "new questions added" banner when something was
// added in the last QUESTION_WINDOW days. Events, hackathons and
// recruitments stay on the strip while they are upcoming or ongoing.
const QUESTION_WINDOW_MS = 7 * 86400000;
const MAX_RECENT = 10;

router.get('/recent', async (req, res) => {
  if (recentCache && Date.now() - recentCache.at < RECENT_CACHE_MS) return res.json(recentCache.body);
  const { AptitudeQuestion } = require('../models/Aptitude');
  const take = 6;
  const now = new Date();
  const since = new Date(now.getTime() - QUESTION_WINDOW_MS);
  const live = { $or: [{ publishedAt: null }, { publishedAt: { $lte: now } }] };
  const countAndLatest = (Model, filter, dateField) => Promise.all([
    Model.countDocuments(filter),
    Model.findOne(filter).sort({ [dateField]: -1 }).select(dateField).lean(),
  ]).then(([count, latest]) => ({ count, at: latest?.[dateField] }));

  const [events, hackathons, recruitments, announcements, results, digests, newPuzzles, newAptitude] = await Promise.all([
    // Ongoing or upcoming only.
    safe(Event.find({ status: 'published', $or: [{ endDate: { $gte: now } }, { endDate: null, date: { $gte: new Date(now.getTime() - 86400000) } }] }).sort({ date: 1 }).limit(take).lean()),
    safe(Hackathon.find({ status: 'published', resultsPublished: { $ne: true }, submissionEnd: { $gte: now } }).sort({ submissionEnd: 1 }).limit(take).lean()),
    safe(Recruitment.find({ status: 'published', $or: [{ applyBy: null }, { applyBy: { $gte: now } }] }).sort({ updatedAt: -1 }).limit(take).lean()),
    safe(Announcement.find({ $or: [{ audience: '@all' }, { audience: { $exists: false } }], publishedAt: { $gte: since } }).sort({ publishedAt: -1 }).limit(3).lean()),
    safe(Result.find({ status: 'published', publishedAt: { $gte: since } }).select('slug title summary organization banner publishedAt').sort({ publishedAt: -1 }).limit(3).lean()),
    safe(NewsDigest.find({ status: 'published', publishedAt: { $gte: since, $lte: now } }).sort({ publishedAt: -1 }).limit(1).lean()),
    safe(countAndLatest(ReverseChallenge, { status: 'published', createdAt: { $gte: since }, ...live }, 'createdAt')),
    safe(countAndLatest(AptitudeQuestion, { status: 'published', createdAt: { $gte: since } }, 'createdAt')),
  ]);

  const questionBanner = (summary, kind, label, section, link) => (summary?.count ? [{
    kind, label, title: `${summary.count} new question${summary.count > 1 ? 's' : ''} added in ${section}`,
    image: '', text: `Fresh practice is waiting in ${section}. Try them now.`, meta: null, at: summary.at, link,
  }] : []);

  const ongoing = [
    ...(events || []).map((e) => ({
      kind: 'event', label: e.category || 'Event', title: e.title, image: e.bannerImage?.url || '',
      text: clip(stripHtml(e.description)), meta: e.date, at: e.date, link: `/events/${e.slug}`,
    })),
    ...(hackathons || []).map((h) => ({
      kind: 'hackathon', label: 'Hackathon', title: h.title, image: h.bannerUrl || '',
      text: clip(h.tagline || stripHtml(h.description)), meta: h.regEnd, at: h.regStart || h.createdAt, link: `/hackathons/${h.slug}`,
    })),
    ...(recruitments || []).map((r) => ({
      kind: 'recruitment', label: r.type === 'interview' ? 'Interview' : 'Recruitment', title: `${r.organization}: ${r.title}`, image: r.banner?.url || '',
      text: clip(r.summary || stripHtml(r.description)), meta: r.applyBy, at: r.reviewedAt || r.createdAt, link: `/recruitments/${r.slug}`,
    })),
  ].sort((a, b) => new Date(a.meta || a.at) - new Date(b.meta || b.at));

  const fresh = [
    ...questionBanner(newAptitude, 'update', 'Aptitude', 'Aptitude', '/aptitude'),
    ...questionBanner(newPuzzles, 'puzzle', 'Reverse coding', 'Reverse Coding', '/reverse-coding'),
    ...(announcements || []).map((a) => ({
      kind: 'update', label: 'Announcement', title: a.title, image: (a.attachments || []).find((f) => f.type === 'image')?.url || '',
      text: clip(stripHtml(a.body)), meta: null, at: a.publishedAt || a.createdAt, link: `/updates/${a._id}`,
    })),
    ...(results || []).map((r) => ({
      kind: 'result', label: 'Results', title: r.title, image: r.banner?.url || '',
      text: clip(r.summary || `Results from ${r.organization || 'CodeSphere'} are out.`), meta: null, at: r.publishedAt, link: `/results/${r.slug}`,
    })),
    ...(digests || []).map((n) => ({
      kind: 'news', label: 'Tech Brief', title: n.title, image: '',
      text: clip(n.intro || ''), meta: null, at: n.publishedAt, link: `/news/${n.slug}`,
    })),
  ]
    .filter((item) => item.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at));

  // Ongoing events first; they stay until they end.
  const items = [...ongoing, ...fresh].slice(0, MAX_RECENT);

  const body = { success: true, items };
  recentCache = { at: Date.now(), body };
  return res.json(body);
});

module.exports = router;
