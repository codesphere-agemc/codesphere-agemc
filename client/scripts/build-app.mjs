// Runs after `vite build`. Makes the Android app's copy of the website and
// the live-update files the app downloads:
//   dist-app/                     web files the APK carries (no big media)
//   dist/app-bundle/<build>.zip   the same files, zipped, for live updates
//   dist/app-bundle/latest.json   { build, url, checksum, minNative, size }
// Big media (videos, the song) stay on the website; the app streams them.
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import process from 'node:process'
import { zipSync } from 'fflate'

const root = process.cwd()
const dist = join(root, 'dist')
const out = join(root, 'dist-app')
const native = JSON.parse(readFileSync(join(root, 'app-native.json'), 'utf8'))

// Not needed inside the app: media (streamed from the site), search-engine
// and link-preview files, and the live-update folder itself.
const SKIP = [
  /\.(mp4|webm|mov|mp3|m4a|mpeg|wav|ogg)$/i,
  /^app-bundle(\/|$)/,
  /^share(\/|$)/,
  /^coding-club(\/|$)/,
  /^google[0-9a-f]+\.html$/,
  /^robots\.txt$/,
  /^push-sw\.js$/,
  /^\.well-known(\/|$)/,
]

function commit() {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA
  if (sha) return sha.slice(0, 7)
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'local'
  }
}

// Sortable and unique: web-20270315.0930-abc1234 (UTC).
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '.').slice(0, 13)
const build = `web-${stamp}-${commit()}`

if (!existsSync(join(dist, 'index.html'))) {
  console.error('build-app: run vite build first (dist/index.html is missing).')
  process.exit(1)
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const files = {}
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const rel = relative(dist, full).split(sep).join('/')
    if (SKIP.some((rule) => rule.test(rel))) continue
    if (statSync(full).isDirectory()) walk(full)
    else {
      cpSync(full, join(out, rel))
      files[rel] = readFileSync(full)
    }
  }
}
walk(dist)

// The website prefetches big media it serves itself (the winter music). The app
// copy leaves that media out and streams it from the site only when it plays,
// so drop those hints: they would fail, and cost phones mobile data.
const html = files['index.html'].toString('utf8')
const appHtml = html.replace(/[ \t]*<link rel="(?:prefetch|preload)" href="[^"]*\.(?:mp3|m4a|mpeg|mp4|webm)"[^>]*>\r?\n?/gi, '')
writeFileSync(join(out, 'index.html'), appHtml)
files['index.html'] = Buffer.from(appHtml)

const info = { build, minNative: native.minNativeForWeb, builtAt: new Date().toISOString() }
const infoBytes = Buffer.from(JSON.stringify(info))
writeFileSync(join(out, 'app-build.json'), infoBytes)
files['app-build.json'] = infoBytes

// Already-compressed files are stored, the rest deflated.
const zipped = zipSync(Object.fromEntries(Object.entries(files).map(([name, data]) => [
  name, [new Uint8Array(data), { level: /\.(png|jpe?g|webp|gif|woff2?|zip)$/i.test(name) ? 0 : 9 }],
])))
const bundleDir = join(dist, 'app-bundle')
mkdirSync(bundleDir, { recursive: true })
writeFileSync(join(bundleDir, `${build}.zip`), zipped)
writeFileSync(join(bundleDir, 'latest.json'), JSON.stringify({
  ...info,
  url: `app-bundle/${build}.zip`,
  checksum: createHash('sha256').update(zipped).digest('hex'),
  size: zipped.length,
}, null, 2))

const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`
console.log(`build-app: ${build}, ${Object.keys(files).length} files, app copy ${mb(Object.values(files).reduce((s, f) => s + f.length, 0))}, zip ${mb(zipped.length)}`)
