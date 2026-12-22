import '../global.css';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';

// The navigation stack in the current theme: a header with no shadow, in the screen colour, with the title in Inter.
function ThemedStack() {
  const { scheme, colors } = useTheme();
  return (
    <>
      <Stack
        screenOptions={{
          title: 'Rally',
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          headerStyle: { backgroundColor: colors.canvas },
          headerTintColor: colors.fg,
          headerTitleStyle: { fontFamily: 'Inter_600SemiBold', fontSize: 17, color: colors.fg },
          contentStyle: { backgroundColor: colors.canvas },
        }}
      />
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <ThemedStack />
    </ThemeProvider>
  );
}
