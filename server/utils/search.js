// One search over events, guides, projects, the forum, news and members.
// Every word typed has to appear in an item's title, tags or other listed
// fields. Only things any member may open are looked at: no drafts, unlisted
// projects or removed posts, and never an email address or phone number.
const { DailyNews } = require('../models/DailyNews');
const Event = require('../models/Event');
const { ForumThread } = require('../models/Forum');
const { Hackathon } = require('../models/Hackathon');
const InterviewExperience = require('../models/InterviewExperience');
const { NewsDigest } = require('../models/News');
const { Project } = require('../models/Project');
const StudyGuide = require('../models/StudyGuide');
const User = require('../models/User');

const MIN = 2;
const MAX = 60;
const MAX_WORDS = 6;
const EACH = 4; // shown per group
const LOOK = 40; // best matches are picked from this many
const SLOW_MS = 3000;

const wordsOf = (text) => String(text).normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean).slice(0, MAX_WORDS);
const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const day = (date) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(date));

// 0: the title starts with what was typed. 1: a word in it does. 2: elsewhere.
function distance(title, words) {
  const text = String(title || '').toLowerCase();
  if (text.startsWith(words.join(' '))) return 0;
  return words.every((word) => text.split(/[^\p{L}\p{M}\p{N}+#]+/u).some((part) => part.startsWith(word))) ? 1 : 2;
}

async function find(Model, { fields, only, select, sort, title = 'title', show }, words) {
  const filter = { ...only, $and: words.map((word) => ({ $or: fields.map((field) => ({ [field]: { $regex: escape(word), $options: 'i' } })) })) };
  const rows = await Model.find(filter).select(select).sort(sort).limit(LOOK).maxTimeMS(SLOW_MS).lean();
  return rows
    .map((row, i) => ({ item: show(row), near: distance(row[title], words), i }))
    .sort((a, b) => a.near - b.near || a.i - b.i)
    .slice(0, EACH);
}

const best = (lists) => lists.flat().sort((a, b) => a.near - b.near).slice(0, EACH).map((r) => r.item);

const groups = (now) => [
  {
    id: 'events',
    label: 'Events and hackathons',
    parts: [
      [Event, { fields: ['title', 'category', 'venue'], only: { status: 'published', slug: { $type: 'string' } }, select: 'title slug category date', sort: { date: -1 }, show: (e) => ({ title: e.title, detail: `${e.category}, ${day(e.date)}`, path: `/events/${encodeURIComponent(e.slug)}` }) }],
      [Hackathon, { fields: ['title', 'tagline', 'tracks'], only: { status: 'published' }, select: 'title slug submissionStart', sort: { submissionStart: -1 }, show: (h) => ({ title: h.title, detail: `Hackathon, ${day(h.submissionStart)}`, path: `/hackathons/${encodeURIComponent(h.slug)}` }) }],
    ],
  },
  {
    id: 'guides',
    label: 'Study guides',
    parts: [[StudyGuide, { fields: ['title', 'topic', 'tags', 'summary'], only: { status: 'published' }, select: 'title slug topic level', sort: { order: 1 }, show: (g) => ({ title: g.title, detail: `${g.topic}, ${g.level}`, path: `/materials/${encodeURIComponent(g.slug)}` }) }]],
  },
  {
    id: 'projects',
    label: 'Projects',
    parts: [[Project, { fields: ['title', 'summary', 'techStack', 'tags'], only: { status: 'published', visibility: 'public' }, select: 'title slug summary', sort: { featured: -1, publishedAt: -1 }, show: (p) => ({ title: p.title, detail: p.summary || '', path: `/projects/${encodeURIComponent(p.slug)}` }) }]],
  },
  {
    id: 'forum',
    label: 'Forum',
    parts: [[ForumThread, { fields: ['title', 'tags'], only: { status: 'visible' }, select: 'title replyCount', sort: { lastActivityAt: -1 }, show: (t) => ({ title: t.title, detail: `${t.replyCount || 0} ${t.replyCount === 1 ? 'reply' : 'replies'}`, path: `/forum/${t._id}` }) }]],
  },
  {
    id: 'interviews',
    label: 'Interview experiences',
    parts: [[InterviewExperience, { fields: ['company', 'role'], only: { status: 'published' }, select: 'company role year', sort: { publishedAt: -1 }, title: 'company', show: (x) => ({ title: `${x.company}: ${x.role}`, detail: `Interview, ${x.year}`, path: `/interviews/${x._id}` }) }]],
  },
  {
    id: 'news',
    label: 'News',
    parts: [
      [NewsDigest, { fields: ['title', 'intro'], only: { status: 'published', publishedAt: { $lte: now } }, select: 'title slug publishedAt', sort: { publishedAt: -1 }, show: (n) => ({ title: n.title, detail: `Tech Brief, ${day(n.publishedAt)}`, path: `/news/${encodeURIComponent(n.slug)}` }) }],
      [DailyNews, { fields: ['title', 'tags'], only: {}, select: 'title url sourceName publishedAt', sort: { publishedAt: -1 }, show: (n) => ({ title: n.title, detail: `${n.sourceName}, ${day(n.publishedAt)}`, url: n.url }) }],
    ],
  },
  {
    id: 'members',
    label: 'Members',
    parts: [[User, { fields: ['name', 'username'], only: { role: 'user', username: { $type: 'string' } }, select: 'name username collegeName', sort: { name: 1 }, title: 'name', show: (u) => ({ title: u.name, detail: [`@${u.username}`, u.collegeName].filter(Boolean).join(', '), path: `/user/${encodeURIComponent(u.username)}` }) }]],
  },
];

async function search(text) {
  const q = typeof text === 'string' ? text.trim().slice(0, MAX) : '';
  const words = wordsOf(q);
  if (q.length < MIN) return { groups: [] };
  const found = await Promise.all(groups(new Date()).map(async ({ id, label, parts }) => {
    // One slow or broken part must not take the rest down.
    const lists = await Promise.all(parts.map(([Model, part]) => find(Model, part, words).catch((error) => {
      console.error(`Search error (${id}):`, error.message);
      return [];
    })));
    return { id, label, items: best(lists) };
  }));
  return { groups: found.filter((group) => group.items.length) };
}

module.exports = { search };
