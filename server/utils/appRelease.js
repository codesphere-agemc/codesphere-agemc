// The latest Android APK, read from the repo's GitHub releases (tags app-v*).
// The release workflow (.github/workflows/android-release.yml) uploads
// CodeSphere.apk and android.json ({ versionCode, versionName, sizeBytes, sha256 }).
// Cached for 10 minutes; if GitHub is unreachable the last answer is kept.
const REPO = process.env.APP_RELEASES_REPO || 'codesphere-agemc/codesphere-agemc';
const TAG_PREFIX = 'app-v';
const CACHE_MS = 10 * 60 * 1000;

let cache = null; // { at, release }
let testRelease;

const headers = () => {
  const h = { Accept: 'application/vnd.github+json', 'User-Agent': 'CodeSphere-App-Updates', 'X-GitHub-Api-Version': '2022-11-28' };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
};

// Release notes are Markdown; the app shows plain text.
const plainNotes = (body = '') => String(body)
  .replace(/\r\n?/g, '\n')
  .replace(/^#+\s*/gm, '')
  .replace(/\*\*(.+?)\*\*/g, '$1')
  .replace(/\[(.+?)\]\((.+?)\)/g, '$1')
  .trim()
  .slice(0, 1500);

async function fetchLatest() {
  const response = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, { headers: headers(), signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`GitHub releases ${response.status}`);
  const releases = await response.json();
  const release = releases.find((r) => !r.draft && !r.prerelease && String(r.tag_name).startsWith(TAG_PREFIX));
  if (!release) return null;
  const asset = (name) => release.assets?.find((a) => a.name === name);
  const apk = asset('CodeSphere.apk');
  const meta = asset('android.json');
  if (!apk || !meta) return null;
  const infoResponse = await fetch(meta.browser_download_url, { headers: { 'User-Agent': 'CodeSphere-App-Updates' }, signal: AbortSignal.timeout(15000) });
  if (!infoResponse.ok) throw new Error(`android.json ${infoResponse.status}`);
  const info = await infoResponse.json();
  return {
    versionCode: Number(info.versionCode),
    versionName: String(info.versionName || release.tag_name.slice(TAG_PREFIX.length)),
    sizeBytes: Number(info.sizeBytes || apk.size || 0),
    sha256: String(info.sha256 || ''),
    apkUrl: apk.browser_download_url,
    notes: plainNotes(release.body),
    publishedAt: release.published_at,
  };
}

async function latestAndroidRelease({ fresh = false } = {}) {
  if (testRelease !== undefined) return testRelease;
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.release;
  try {
    const release = await fetchLatest();
    cache = { at: Date.now(), release };
    return release;
  } catch (error) {
    console.error('App release lookup failed:', error.message);
    if (cache) return cache.release;
    throw error;
  }
}

// What the app and the /app page get.
function publicRelease(release) {
  if (!release) return null;
  return {
    ...release,
    sizeMb: release.sizeBytes ? Math.round((release.sizeBytes / 1024 / 1024) * 10) / 10 : null,
    // Below this, the app shows the update as required (env APP_MIN_VERSION_CODE).
    minVersionCode: Number(process.env.APP_MIN_VERSION_CODE || 0),
    // Always the newest APK (for the website's download button).
    latestUrl: `https://github.com/${REPO}/releases/latest/download/CodeSphere.apk`,
  };
}

function setReleaseForTests(release) {
  testRelease = release;
}

module.exports = { latestAndroidRelease, publicRelease, setReleaseForTests };
