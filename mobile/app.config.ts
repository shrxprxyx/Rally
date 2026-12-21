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

// google-services.json comes from Firebase and is never committed.
const googleServicesFile = './google-services.json';

const config: ExpoConfig = {
  name: 'Rally',
  slug: 'rally',
  version: '0.0.1',
  orientation: 'portrait',
  scheme: 'rally',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  android: {
    package: 'com.rally.app',
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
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
    ['expo-camera', { cameraPermission: 'Rally scans court QR codes to check you in.' }],
    ['expo-location', { locationWhenInUsePermission: 'Rally uses your location to find nearby courts.' }],
    'expo-notifications',
    // Owners pick court photos from the gallery (part 10). The camera is already declared for QR scanning,
    // and nothing records audio, so the picker asks for neither.
    ['expo-image-picker', { photosPermission: 'Rally uses your photos to show your courts to players.', cameraPermission: false, microphonePermission: false }],
    // Phase 0 only: lets release APKs call a plain-http local API.
    ['expo-build-properties', { android: { usesCleartextTraffic: true } }],
  ],
  experiments: { typedRoutes: true },
};

export default config;
