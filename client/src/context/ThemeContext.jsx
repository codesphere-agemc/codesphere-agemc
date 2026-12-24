/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../lib/api';
import { useAuth } from './AuthContext';
import { isAdminUser } from '../lib/roles';
import {
  APPLIED_STORAGE_KEY,
  CONFIG_STORAGE_KEY,
  FALLBACK_CONFIG,
  LEGACY_STORAGE_KEY,
  THEME_STORAGE_KEY,
  VERSIONS,
  VERSION_IDS,
  isFestiveSeason,
  resolveVersion,
  versionById,
} from '../lib/theme';

// Site versions (lib/theme.js). Which ones a visitor may pick comes from the
// server; admins may pick any. Must sit inside AuthProvider.
const ThemeContext = createContext({
  version: 'default',
  versions: [],
  setVersion: () => {},
  christmas: false,
  festive: false,
  snowfall: false,
});

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Storage blocked (private mode).
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not saved; the choice still applies until the page is closed.
  }
};

function cleanConfig(raw) {
  const active = VERSION_IDS.filter((id) => raw?.active?.includes(id));
  if (!active.length) return FALLBACK_CONFIG;
  return { active, defaultVersion: active.includes(raw.defaultVersion) ? raw.defaultVersion : active[0] };
}

function initialConfig() {
  try {
    return cleanConfig(JSON.parse(read(CONFIG_STORAGE_KEY)));
  } catch {
    return FALLBACK_CONFIG;
  }
}

function initialPick() {
  const saved = read(THEME_STORAGE_KEY);
  if (saved) return saved;
  // The old on/off switch: 'winter' was today's Christmas version.
  const legacy = read(LEGACY_STORAGE_KEY);
  if (legacy === 'winter') return 'christmas';
  if (legacy === 'default') return 'default';
  return null; // No choice yet: the first-visit default applies.
}

export function ThemeProvider({ children }) {
  const { user } = useAuth();
  const isAdmin = isAdminUser(user);
  const [config, setConfig] = useState(initialConfig);
  const [picked, setPicked] = useState(initialPick);

  // Takes a config from the server (or the admin controller, right after it saves).
  const applyConfig = useCallback((raw) => {
    const next = cleanConfig(raw);
    setConfig(next);
    write(CONFIG_STORAGE_KEY, JSON.stringify(next));
  }, []);

  // Load the live list on start, and again when the tab comes back into view,
  // so a version an admin turns off disappears without a reload.
  useEffect(() => {
    let cancelled = false;
    const load = () => apiRequest('/site/themes')
      .then((data) => { if (!cancelled) applyConfig(data); })
      .catch(() => {}); // Offline or server down: keep the last known list.
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [applyConfig]);

  const available = isAdmin ? VERSION_IDS : config.active;
  const version = resolveVersion(picked, available, config.defaultVersion);
  const christmas = version === 'christmas';
  // Christmas decorations: the Christmas version, inside the festive dates.
  const festive = christmas && isFestiveSeason();

  useEffect(() => {
    const root = document.documentElement;
    const { dataTheme } = versionById(version);
    if (dataTheme) root.dataset.theme = dataTheme;
    else delete root.dataset.theme;
    if (festive) root.dataset.festive = 'true';
    else delete root.dataset.festive;
    write(APPLIED_STORAGE_KEY, version);
  }, [version, festive]);

  const setVersion = useCallback((id) => {
    if (!VERSION_IDS.includes(id)) return;
    setPicked(id);
    write(THEME_STORAGE_KEY, id);
  }, []);

  // What the navbar switch lists: every version this visitor may pick, with
  // `live: false` on the ones only admins can see.
  const versions = useMemo(
    () => VERSIONS.filter((v) => available.includes(v.id)).map((v) => ({ ...v, live: config.active.includes(v.id) })),
    [available, config.active],
  );

  const value = useMemo(() => ({
    version,
    versions,
    setVersion,
    config,
    applyConfig,
    christmas,
    festive,
    snowfall: version === 'winter',
  }), [version, versions, setVersion, config, applyConfig, christmas, festive]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
