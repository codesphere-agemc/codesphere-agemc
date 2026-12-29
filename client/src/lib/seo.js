// Per-page title, description and canonical link for search engines.
// Google renders the app, so setting these from React is enough. /coding-club is
// also written as plain HTML at build time (see vite.config.js).
import { useEffect } from 'react';

export const SITE_URL = 'https://codesphereagemc.vercel.app';
const SITE_NAME = 'CodeSphere';
const DEFAULT_DESCRIPTION = 'CodeSphere is the student coding club at Alipurduar Government Engineering and Management College (AGEMC): events, hackathons, projects and placement practice.';

function setMeta(attr, key, content) {
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function setCanonical(href) {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

/**
 * useSeo({ title, fullTitle, description, path, noindex })
 * fullTitle: the whole title, used as it is instead of title.
 * title: page name, shown as "title | CodeSphere". path: canonical path ("/aptitude").
 * noindex: keep the page out of search results (sign-in pages and similar).
 */
export function useSeo({ title, fullTitle: exactTitle, description, path, noindex = false }) {
  useEffect(() => {
    const fullTitle = exactTitle || (title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} | AGEMC Coding Club, Alipurduar`);
    const desc = (description || DEFAULT_DESCRIPTION).replace(/\s+/g, ' ').trim().slice(0, 160);
    const url = `${SITE_URL}${path ?? window.location.pathname}`;
    document.title = fullTitle;
    setMeta('name', 'description', desc);
    setMeta('name', 'robots', noindex ? 'noindex, follow' : 'index, follow');
    setMeta('property', 'og:title', fullTitle);
    setMeta('property', 'og:description', desc);
    setMeta('property', 'og:url', url);
    setMeta('name', 'twitter:title', fullTitle);
    setMeta('name', 'twitter:description', desc);
    setCanonical(url);
  }, [title, exactTitle, description, path, noindex]);
}
