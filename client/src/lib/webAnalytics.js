// Vercel Web Analytics: what a page view may say about the visitor.
// Page addresses are cleaned here before they are sent.

// /user/<x> and /admin/<x> are either one of our own pages or a member's
// username. Anything not listed counts as a username, so a page missing here
// only shows up as [member].
const OWN_PAGES = {
  user: ['overview', 'milestone', 'me', 'activities', 'results', 'discover', 'projects', 'skills', 'badges', 'settings'],
  admin: ['forum', 'reverse-coding', 'materials', 'review', 'recruitments', 'interviews', 'analytics', 'site-versions', 'aptitude', 'results', 'projects', 'hackathons', 'news', 'new-year', 'events'],
};

export function cleanPageUrl(href) {
  const url = new URL(href);
  const [, area, page] = url.pathname.split('/');
  if (page && Object.hasOwn(OWN_PAGES, area) && !OWN_PAGES[area].includes(page)) {
    url.pathname = `/${area}/[member]`;
  } else {
    // Database ids: count every test attempt, draft… as one page.
    url.pathname = url.pathname.replace(/\/[0-9a-f]{24}(?=\/|$)/gi, '/[id]').replace(/^\/p\/.+/, '/p/[member]').replace(/^\/certificate\/.+/, '/certificate/[code]').replace(/^\/aptitude\/challenge\/.+/, '/aptitude/challenge/[code]');
  }
  // Searches and filters stay private; campaign tags (utm_source…) are kept.
  for (const key of [...url.searchParams.keys()]) {
    if (!key.startsWith('utm_')) url.searchParams.delete(key);
  }
  url.hash = '';
  return url.href;
}

export const beforeSend = (event) => ({ ...event, url: cleanPageUrl(event.url) });
