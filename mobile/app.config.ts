import fs from 'node:fs';
import { parseEnv } from 'node:util';
import type { ExpoConfig } from 'expo/config';

// One `.env` at the repo root serves the API and the app, but Expo only looks in `mobile/`. Copy over the variables
// the app may read (EXPO_PUBLIC_*, which end up inside the APK) and nothing else, so the API's secrets never reach a build.
// A value that is already set, for example on the command line, wins over the file.
const rootEnvFile = '../.env';
if (fs.existsSync(rootEnvFile)) {
  for (const [name, value] of Object.entries(parseEnv(fs.readFileSync(rootEnvFile, 'utf8')))) {
    if (name.startsWith('EXPO_PUBLIC_') && value && process.env[name] === undefined) process.env[name] = value;
  }
}

const usesCleartextTraffic = [process.env.EXPO_PUBLIC_API_URL, process.env.EXPO_PUBLIC_SUPABASE_URL].some((url) =>
  url?.trim().startsWith('http://'),
);

// google-services.json comes from Firebase and is never committed.
const googleServicesFile = './google-services.json';

// Fonts are embedded in the app at build time, so text and icons are drawn on the first frame. The name a font is used by in
// the app is its file name without ".ttf": Inter_400Regular, Feather and so on (see tailwind.config.js).
const fontFile = (file: string) => require.resolve(file);
const fonts = [
  '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf',
  '@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf',
  '@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf',
  '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf',
  '@expo-google-fonts/instrument-serif/400Regular/InstrumentSerif_400Regular.ttf',
  '@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Feather.ttf',
].map(fontFile);

const config: ExpoConfig = {
  name: 'Rally',
  slug: 'rally',
  version: '0.0.1',
  orientation: 'portrait',
  scheme: 'rally',
  // Rally is dark only. 'dark' also makes the Android window, splash and system bars start dark.
  userInterfaceStyle: 'dark',
  backgroundColor: '#0a0a0a',
  icon: './assets/icon.png',
  android: {
    package: 'com.rally.app',
    adaptiveIcon: {
      backgroundColor: '#0a0a0a',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: ['ACCESS_FINE_LOCATION', 'CAMERA', 'POST_NOTIFICATIONS'],
    ...(fs.existsSync(googleServicesFile) && { googleServicesFile }),
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    // A plain dark splash: the first screen after it is the loading screen with the wordmark.
    ['expo-splash-screen', { backgroundColor: '#0a0a0a' }],
    ['expo-font', { fonts }],
    ['expo-camera', { cameraPermission: 'Rally scans court QR codes to check you in.' }],
    ['expo-location', { locationWhenInUsePermission: 'Rally uses your location to find nearby courts.' }],
    'expo-notifications',
    // Owners pick court photos from the gallery (part 10). The camera is already declared for QR scanning,
    // and nothing records audio, so the picker asks for neither.
    ['expo-image-picker', { photosPermission: 'Rally uses your photos for your profile picture and your courts.', cameraPermission: false, microphonePermission: false }],
    // A local build reaches the API and Supabase over plain http through `adb reverse`, so it needs cleartext traffic.
    // A build pointing at hosted https URLs does not, and then Android refuses plain http.
    ['expo-build-properties', { android: { usesCleartextTraffic } }],
  ],
  experiments: { typedRoutes: true },
};

export default config;
