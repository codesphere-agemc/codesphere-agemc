import { lazy, useSyncExternalStore } from 'react';

// A page that is downloaded only when someone opens it.
//
// Every update of the site renames its files, so a tab left open from before
// the update can ask for one that is gone. Loading the page again fetches the
// new names; the address already points at the page the visitor wanted.
const RELOADED_AT = 'codesphere_page_reloaded_at';

let loading = 0;
// After one failure the browser may be missing a style file that it won't ask
// for again, so the next new page has to start from a full load.
let failed = false;
const watchers = new Set();

function change(by) {
  loading += by;
  watchers.forEach((tell) => tell());
}

function reload() {
  window.location.reload();
  return new Promise(() => {}); // Keep the old page until the browser leaves it.
}

// Once a minute at most, so a file that is really missing can't cause a loop.
function mayReload() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT) || 0) < 60_000) return false;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

export function lazyPage(load) {
  return lazy(async () => {
    if (failed && navigator.onLine) return reload();
    const page = load();
    page.catch(() => {}); // Handled below; the wait must not make it "unhandled".
    await null; // React calls this while drawing; the bar may only change after.
    change(1);
    try {
      return await page;
    } catch (error) {
      failed = true;
      if (navigator.onLine && mayReload()) return await reload();
      throw error;
    } finally {
      change(-1);
    }
  });
}

const watch = (tell) => {
  watchers.add(tell);
  return () => watchers.delete(tell);
};

export const usePageLoading = () => useSyncExternalStore(watch, () => loading > 0);
