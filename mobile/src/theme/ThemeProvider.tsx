import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { useColorScheme, vars } from 'nativewind';
import * as SystemUI from 'expo-system-ui';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { themes, type Scheme, type ThemeColors } from './tokens';

export type Preference = 'system' | 'light' | 'dark';

// "#208368" -> "32 131 104". Tailwind reads colours as space-separated channels so that it can add opacity to them.
const channels = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
const kebab = (key: string) => key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

// One set of CSS variables per theme: { '--canvas': '247 249 248', ... }. Built once.
const cssVars = Object.fromEntries(
  (Object.keys(themes) as Scheme[]).map((scheme) => [
    scheme,
    vars(Object.fromEntries(Object.entries(themes[scheme]).map(([key, hex]) => [`--${kebab(key)}`, channels(hex)]))),
  ]),
) as Record<Scheme, ReturnType<typeof vars>>;

type ThemeValue = {
  scheme: Scheme;
  // The same colours as hex, for the few places that cannot use a class (icons, spinners, the status bar).
  colors: ThemeColors;
  preference: Preference;
  setPreference: (preference: Preference) => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

// Wraps the whole app. It applies the colours of the current theme to every class below it and to the navigation bars.
// The theme follows the phone's light or dark setting, until the person picks one (a Profile setting later on).
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { colorScheme, setColorScheme } = useColorScheme();
  const [preference, setPreferenceState] = useState<Preference>('system');
  const setPreference = useCallback(
    (next: Preference) => {
      setPreferenceState(next);
      setColorScheme(next);
    },
    [setColorScheme],
  );
  const scheme: Scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const colors = themes[scheme];

  const value = useMemo<ThemeValue>(
    () => ({ scheme, colors, preference, setPreference }),
    [scheme, colors, preference, setPreference],
  );

  // The window behind the app, which shows between screens while they change. Without this it keeps the colour of the theme the app
  // was opened in, which can flash the wrong colour in the other theme. (The gesture bar is the system's own and follows the theme
  // at launch. It is only stale if the phone's theme is switched while the app is open.)
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.canvas);
  }, [colors.canvas]);

  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, primary: colors.brand, background: colors.canvas, card: colors.surface, text: colors.fg, border: colors.line } };
  }, [scheme, colors]);

  return (
    <ThemeContext.Provider value={value}>
      <NavigationThemeProvider value={navigationTheme}>
        <View style={[{ flex: 1 }, cssVars[scheme]]}>
          <View className="flex-1 bg-canvas">{children}</View>
        </View>
      </NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
