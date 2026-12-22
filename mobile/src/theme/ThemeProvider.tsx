import { DarkTheme, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { vars } from 'nativewind';
import * as SystemUI from 'expo-system-ui';
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { colors, type ThemeColors } from './tokens';

// "#fafafa" -> "250 250 250". Tailwind reads colours as space-separated channels so that it can add opacity to them.
const channels = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
const kebab = (key: string) => key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

// The CSS variables for every colour: { '--canvas': '10 10 10', ... }. Built once.
const cssVars = vars(Object.fromEntries(Object.entries(colors).map(([key, hex]) => [`--${kebab(key)}`, channels(hex)])));

const navigationTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, primary: colors.brand, background: colors.canvas, card: colors.surface, text: colors.fg, border: colors.line },
};

const ThemeContext = createContext<{ colors: ThemeColors } | null>(null);

// Wraps the whole app. Rally is dark only, so there is one set of colours: it is applied to every class below this point and
// to the navigation bars. Hex values are for the few places that cannot use a class (icons, spinners, the system window).
export function ThemeProvider({ children }: { children: ReactNode }) {
  // The window behind the app, which shows between screens while they change.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.canvas);
  }, []);

  const value = useMemo(() => ({ colors }), []);
  return (
    <ThemeContext.Provider value={value}>
      <NavigationThemeProvider value={navigationTheme}>
        <View style={[{ flex: 1 }, cssVars]}>
          <View className="flex-1 bg-canvas">{children}</View>
        </View>
      </NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): { colors: ThemeColors } {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
