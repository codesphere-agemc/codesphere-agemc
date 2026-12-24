import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { ACTIVITIES, CLUB, FAQ, PROFILES } from './src/lib/clubPage.js'

// The commit this build came from: Vercel sets VERCEL_GIT_COMMIT_SHA, local
// builds ask git. Used by version.json below.
function buildCommit() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'unknown'
  }
}

// Publishes /version.json so the deploy check workflow
// (.github/workflows/deploy-check.yml) can tell which commit is live.
function versionFile() {
  return {
    name: 'codesphere-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ commit: buildCommit(), builtAt: new Date().toISOString() }),
      })
    },
  }
}

// Writes /coding-club/index.html: the built index.html with that page's own
// title, description and text, so search engines can read it without running
// the app. React replaces the text with the real page when it starts.
function clubPageHtml() {
  const SITE = 'https://codesphereagemc.vercel.app'
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`
  const body = [
    `<h1>${esc(CLUB.heading)}</h1><p>${esc(CLUB.intro)}</p>`,
    `<p>${link('/register', 'Join CodeSphere')} ${link('/contact', 'Contact the team')} ${link('/', 'CodeSphere home')}</p>`,
    '<h2>What we do</h2>',
    ...ACTIVITIES.map((a) => `<h3>${esc(a.title)}</h3><p>${esc(a.text)} ${a.to ? link(a.to, a.link) : ''}</p>`),
    `<h2>Follow CodeSphere</h2><ul>${PROFILES.map((p) => `<li>${link(p.url, `CodeSphere on ${p.name}`)}</li>`).join('')}</ul>`,
    '<h2>Common questions</h2>',
    ...FAQ.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)} ${f.href ? link(f.href, f.link) : ''}</p>`),
  ].join('\n')

  // Fails the build if index.html changes shape, instead of publishing a wrong page.
  const swap = (html, pattern, value) => {
    if (!pattern.test(html)) throw new Error(`coding-club page: ${pattern} not found in index.html`)
    return html.replace(pattern, () => value)
  }
  const meta = (html, attr, key, value) =>
    swap(html, new RegExp(`<meta\\s+${attr}="${key}"\\s+content="[^"]*"\\s*/?>`), `<meta ${attr}="${key}" content="${esc(value)}" />`)

  return {
    name: 'codesphere-club-page',
    apply: 'build',
    writeBundle({ dir }) {
      let html = readFileSync(join(dir, 'index.html'), 'utf8')
      html = swap(html, /<!-- No canonical link here[\s\S]*?-->/, '')
      html = swap(html, /<title>[^<]*<\/title>/, `<title>${esc(CLUB.title)}</title>\n    <link rel="canonical" href="${SITE}${CLUB.path}" />`)
      html = meta(html, 'name', 'description', CLUB.description)
      html = meta(html, 'property', 'og:title', CLUB.title)
      html = meta(html, 'property', 'og:image:alt', CLUB.title)
      html = meta(html, 'property', 'og:description', CLUB.description)
      html = meta(html, 'property', 'og:url', SITE + CLUB.path)
      html = meta(html, 'name', 'twitter:title', CLUB.title)
      html = meta(html, 'name', 'twitter:description', CLUB.description)
      html = swap(html, /<noscript>[\s\S]*?<\/noscript>/, '')
      html = swap(html, /<div id="root"><\/div>/, `<div id="root"><main style="max-width:760px;margin:0 auto;padding:120px 20px 80px">\n${body}\n</main></div>`)
      mkdirSync(join(dir, CLUB.path), { recursive: true })
      writeFileSync(join(dir, CLUB.path, 'index.html'), html)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), versionFile(), clubPageHtml()],
})
