// Has this browser opened the 2026 changelog? Its invitation then leaves the home
// page. (Apart from changelog.js, so the home page doesn't load the card drawing.)
const SEEN_KEY = 'codesphere_changelog_2026_seen';
export function changelogSeen(seen) {
  try {
    if (seen) localStorage.setItem(SEEN_KEY, '1');
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}
