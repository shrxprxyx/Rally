import type { NativeStackNavigationOptions } from 'expo-router';
import { useTheme } from './ThemeProvider';

// How a navigation header looks in the current theme: no shadow, the screen colour behind it, the title in Inter.
// Used by every stack in the app, so a header never looks different from one screen to the next.
export function useStackOptions(): NativeStackNavigationOptions {
  const { colors } = useTheme();
  return {
    title: 'Rally',
    headerShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal',
    headerStyle: { backgroundColor: colors.canvas },
    headerTintColor: colors.fg,
    headerTitleStyle: { fontFamily: 'Inter_600SemiBold', fontSize: 17, color: colors.fg },
    contentStyle: { backgroundColor: colors.canvas },
  };
}
