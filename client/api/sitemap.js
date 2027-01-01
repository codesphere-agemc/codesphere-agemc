// /sitemap.xml for search engines (rewritten here in vercel.json).
// Lists the pages anyone can open without signing in: fixed pages, every
// aptitude topic, published recruitment posts, and the portfolios of members who
// allowed it (fetched from the API).

const SITE = 'https://codesphereagemc.vercel.app';

const STATIC = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/coding-club', changefreq: 'monthly', priority: '0.9' },
  { path: '/aptitude', changefreq: 'weekly', priority: '0.9' },
  { path: '/aptitude/tests', changefreq: 'weekly', priority: '0.8' },
  { path: '/aptitude/daily', changefreq: 'daily', priority: '0.7' },
  { path: '/aptitude/leaderboard', changefreq: 'daily', priority: '0.6' },
  { path: '/recruitments', changefreq: 'daily', priority: '0.8' },
  { path: '/internships-professors', changefreq: 'daily', priority: '0.8' },
  { path: '/contact', changefreq: 'monthly', priority: '0.5' },
];

const escapeXml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

async function getJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const api = (process.env.VITE_API_URL || process.env.API_URL || '').replace(/\/+$/, '');
  const urls = [...STATIC];

  if (api) {
    const [catalog, recruitments, open] = await Promise.all([
      getJson(`${api}/aptitude/catalog`),
      getJson(`${api}/recruitments`),
      getJson(`${api}/portfolio`),
    ]);
    (catalog?.categories || []).forEach((c) => (c.topics || []).forEach((t) => {
      if (t.slug) urls.push({ path: `/aptitude/topics/${t.slug}`, changefreq: 'weekly', priority: '0.7' });
    }));
    (recruitments?.recruitments || []).forEach((r) => {
      if (r.slug) urls.push({ path: `/recruitments/${r.slug}`, changefreq: 'weekly', priority: '0.6', lastmod: r.updatedAt || r.createdAt });
    });
    // Only members who said search engines may list their portfolio.
    (open?.portfolios || []).forEach((p) => urls.push({ path: `/p/${encodeURIComponent(p.username)}`, changefreq: 'monthly', priority: '0.5', lastmod: p.updatedAt }));
  }

  const body = urls.map((u) => {
    const lastmod = u.lastmod && !Number.isNaN(new Date(u.lastmod).getTime()) ? `<lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod>` : '';
    return `  <url><loc>${escapeXml(SITE + u.path)}</loc>${lastmod}<changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`;
  }).join('\n');

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
}
