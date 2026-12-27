// Has this browser opened a New Year page ('changelog_2026', 'capsule')? Its
// invitation then leaves the home page.
export function seen(page, mark) {
  const key = `codesphere_${page}_seen`;
  try {
    if (mark) localStorage.setItem(key, '1');
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}
