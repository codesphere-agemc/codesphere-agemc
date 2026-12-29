import { APP_COMING_SOON } from '../src/lib/appStatus.js';

const FALLBACK_TITLE = 'CodeSphere | AGEMC Coding Club, Alipurduar';
const FALLBACK_DESCRIPTION =
  'CodeSphere is the student coding club at Alipurduar Government Engineering and Management College (AGEMC): events, hackathons, projects and placement practice.';

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character]));

const safeHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : '';
  } catch {
    return '';
  }
};

const requestOrigin = (req) => {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const protocol = req.headers['x-forwarded-proto'] || 'https';
  return `${protocol}://${host}`;
};

// Christmas look from 1 Dec to 6 Jan (India time), as on the site itself.
function isFestive(now = new Date()) {
  const [, month, day] = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('-').map(Number);
  return month === 12 || (month === 1 && day <= 6);
}

// /leaderboard (shared as /leaderboard#race; the #race part never reaches the
// server): the half-year race banner instead of the logo.
function raceMeta(origin, now = new Date()) {
  return {
    title: 'CodeSphere Half-Year Race: the top 3 win exciting prizes',
    description: 'Two races every year, Jan–Jun and Jul–Dec. The top 3 win a certificate, a badge & exciting prizes, and merged GitHub PRs earn 2× XP. Grab your spot!',
    image: `${origin}/share/${isFestive(now) ? 'race-christmas' : 'race'}.jpg`,
    imageWidth: 1200,
    imageHeight: 630,
    url: `${origin}/leaderboard#race`,
    siteName: 'CodeSphere',
  };
}

async function loadMeta(path, origin) {
  if (path === '/leaderboard' || path.startsWith('/leaderboard/')) return raceMeta(origin);
  if (path === '/2027') {
    return {
      title: 'Hello, 2027: count down with CodeSphere',
      description: 'At midnight on 31 December we light up the sky together. Come and launch a firework with your name on it.',
      image: `${origin}/share/2027.jpg`,
      imageWidth: 1200,
      imageHeight: 630,
      url: `${origin}/2027`,
      siteName: 'CodeSphere',
    };
  }
  if (path === '/app') {
    return {
      title: APP_COMING_SOON ? 'CodeSphere Android App: Coming Soon' : 'CodeSphere Android App',
      description: APP_COMING_SOON
        ? 'Coming soon to your phone: coding practice, aptitude, events and the half-year race, with notifications and automatic updates.'
        : 'Get CodeSphere on your phone: coding practice, aptitude, events and the half-year race, with notifications and automatic updates.',
      image: `${origin}/email-logo.png`,
      url: `${origin}/app`,
      siteName: 'CodeSphere',
    };
  }

  const fallback = {
    title: FALLBACK_TITLE,
    description: FALLBACK_DESCRIPTION,
    image: `${origin}/email-logo.png`,
    url: `${origin}${path}`,
    siteName: 'CodeSphere',
  };

  const apiBase = (process.env.VITE_API_URL || process.env.API_URL || '').replace(/\/+$/, '');
  if (!apiBase) return fallback;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const response = await fetch(`${apiBase}/share?path=${encodeURIComponent(path)}`, {
      signal: controller.signal,
    });
    if (!response.ok) return fallback;

    const data = await response.json();
    return {
      title: data.title || fallback.title,
      description: data.description || fallback.description,
      image: safeHttpUrl(data.image) || fallback.image,
      url: safeHttpUrl(data.url) || fallback.url,
      siteName: data.siteName || fallback.siteName,
    };
  } catch {
    return fallback;
  } finally {
    clearTimeout(timeout);
  }
}

export default async function handler(req, res) {
  const rawPath = Array.isArray(req.query.path) ? req.query.path[0] : req.query.path;
  const path = rawPath === '/' ? '/' : `/${String(rawPath || '').replace(/^\/+|\/+$/g, '')}`;
  const origin = requestOrigin(req);
  const meta = await loadMeta(path, origin);

  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const image = escapeHtml(meta.image);
  const url = escapeHtml(meta.url);
  const siteName = escapeHtml(meta.siteName);
  const imageSize = meta.imageWidth && meta.imageHeight
    ? `\n    <meta property="og:image:width" content="${meta.imageWidth}" />\n    <meta property="og:image:height" content="${meta.imageHeight}" />`
    : '';

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
  res.status(200).send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${siteName}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />${imageSize}
    <meta property="og:image:alt" content="${title}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
  </head>
  <body>
    <p><a href="${url}">${title}</a></p>
  </body>
</html>`);
}
