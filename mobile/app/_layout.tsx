import '../global.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRootNavigationState, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { queryClient } from '../src/lib/queryClient';
import { routeFor } from '../src/lib/routes';
import { AuthProvider, useAuth } from '../src/providers/AuthProvider';
import { useStackOptions } from '../src/theme/navigation';
import { ThemeProvider } from '../src/theme/ThemeProvider';

// Who can see what. Each screen group is open only while the app is in the matching state, so a person can never reach a
// screen that is not for them, not even through a link. When the state changes (signing in, signing out, finishing setup),
// the navigator moves to the right place by itself.
//   loading       a spinner while the saved session is looked for
//   signedOut     login and register
//   profileError  signed in but the profile could not be read: a retry screen
//   needsProfile  signed in with no profile yet: role and name
//   ready         the player's or the owner's home
// The `debug` screens are always open: they are the Phase 0 checks, reached by a long press on the wordmark on the login screen.
function Routes() {
  const { status, role } = useAuth();
  const options = useStackOptions();
  const router = useRouter();
  const navigationReady = Boolean(useRootNavigationState()?.key);
  const target = routeFor(status, role);

  // When the state changes (signing in, signing out, finishing setup), move to the screen for the new state. The first
  // run is skipped: the front door (app/index.tsx) decides where the app opens, and a link into the app is left alone.
  const opened = useRef(false);
  useEffect(() => {
    if (!navigationReady) return;
    if (!opened.current) {
      opened.current = true;
      return;
    }
    // Going back to "loading" needs no move: its guard closes the screen being left, and the front door sends the person on.
    // Replacing to it here ran before the guard had opened it, which Expo Router refuses with a warning.
    if (target === '/loading') return;
    router.replace(target);
  }, [navigationReady, target, router]);

  return (
    <>
      <Stack screenOptions={{ ...options, headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={status === 'loading'}>
          <Stack.Screen name="loading" options={{ animation: 'none' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'profileError'}>
          <Stack.Screen name="profile-error" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'needsProfile'}>
          <Stack.Screen name="profile-setup" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'ready' && role === 'player'}>
          <Stack.Screen name="player" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'ready' && role === 'court_owner'}>
          <Stack.Screen name="owner" />
        </Stack.Protected>
        <Stack.Screen name="debug" />
      </Stack>
      <StatusBar style="light" />
    </>
  );
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <Routes />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
