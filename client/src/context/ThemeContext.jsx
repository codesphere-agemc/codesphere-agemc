/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { THEME_STORAGE_KEY, WINTER_SEASON_ON, isFestiveSeason } from '../lib/theme';

const ThemeContext = createContext({ winter: false, festive: false, toggleWinter: () => {} });

function initialWinter() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'winter') return true;
    if (saved === 'default') return false;
  } catch {
    // Storage blocked (private mode): fall back to the season setting.
  }
  return WINTER_SEASON_ON;
}

export function ThemeProvider({ children }) {
  const [winter, setWinter] = useState(initialWinter);

  useEffect(() => {
    const root = document.documentElement;
    if (winter) root.dataset.theme = 'winter';
    else delete root.dataset.theme;
  }, [winter]);

  const toggleWinter = useCallback(() => {
    setWinter((on) => {
      const next = !on;
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next ? 'winter' : 'default');
      } catch {
        // Not saved; the choice still applies until the page is closed.
      }
      return next;
    });
  }, []);

  // Christmas decorations: Winter on, and inside the festive dates.
  const festive = winter && isFestiveSeason();

  useEffect(() => {
    const root = document.documentElement;
    if (festive) root.dataset.festive = 'true';
    else delete root.dataset.festive;
  }, [festive]);

  return <ThemeContext.Provider value={{ winter, festive, toggleWinter }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
