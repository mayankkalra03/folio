import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { darkColors, lightColors, ThemeColors } from './colors';
import { radius, spacing, iconSize, iconStroke } from './spacing';
import { fontFamilies, typography } from './typography';
import { usePreferencesStore } from '@/store/usePreferencesStore';

export interface FolioTheme {
  colors: ThemeColors;
  isDark: boolean;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  fontFamilies: typeof fontFamilies;
  iconSize: typeof iconSize;
  iconStroke: number;
}

const ThemeContext = createContext<FolioTheme | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const themePref = usePreferencesStore((s) => s.theme);

  const isDark =
    themePref === 'dark' ? true : themePref === 'light' ? false : systemScheme === 'dark';

  const value = useMemo<FolioTheme>(
    () => ({
      colors: isDark ? darkColors : lightColors,
      isDark,
      spacing,
      radius,
      typography,
      fontFamilies,
      iconSize,
      iconStroke,
    }),
    [isDark]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): FolioTheme {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}

export { lightColors, darkColors, spacing, radius, typography, fontFamilies, iconSize, iconStroke };
