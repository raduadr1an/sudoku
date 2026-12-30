import React, { createContext, useContext } from 'react';
import { THEME_COLORS, type ThemeColors } from './tokens';

interface ThemeContextValue {
  colors: ThemeColors;
  isDark: boolean;
}

const FIXED_THEME: ThemeContextValue = {
  colors: THEME_COLORS,
  isDark: false,
};

const ThemeContext = createContext<ThemeContextValue>(FIXED_THEME);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <ThemeContext.Provider value={FIXED_THEME}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
