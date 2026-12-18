import fs from 'node:fs';
import type { ExpoConfig } from 'expo/config';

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
    // Phase 0 only: lets release APKs call a plain-http local API.
    ['expo-build-properties', { android: { usesCleartextTraffic: true } }],
  ],
  experiments: { typedRoutes: true },
};

export default config;
