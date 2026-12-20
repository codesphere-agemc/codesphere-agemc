
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

const ThemeContext = createContext(null);

const STORAGE_KEY = 'codesphere-theme';

const themeOptions = [
  { value: 'auto', label: 'Automatic Seasonal' },
  { value: 'dark', label: 'Standard Dark' },
  { value: 'light', label: 'Standard Light' },
  { value: 'spring', label: 'Spring Dark' },
  { value: 'summer', label: 'Summer Dark' },
  { value: 'autumn', label: 'Autumn Dark' },
  { value: 'winter', label: 'Winter Dark' },
];

function getCurrentSeason() {
  const month = new Date().getMonth();

  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';

  return 'winter';
}

function getSavedTheme() {
  try {
    const savedTheme = localStorage.getItem(STORAGE_KEY);

    return themeOptions.some((option) => option.value === savedTheme)
      ? savedTheme
      : 'auto';
  } catch {
    return 'auto';
  }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(getSavedTheme);

  const resolvedTheme = useMemo(
    () => (theme === 'auto' ? getCurrentSeason() : theme),
    [theme],
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Storage may be unavailable.
    }

    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.dataset.themeMode = theme;
    document.documentElement.style.colorScheme =
      resolvedTheme === 'light' ? 'light' : 'dark';
  }, [theme, resolvedTheme]);

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      resolvedTheme,
      themeOptions,
    }),
    [theme, resolvedTheme],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }

  return context;
}
