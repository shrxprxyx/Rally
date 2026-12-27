import { LogBox } from 'react-native';

// React Native warns that ImageBackground is deprecated whenever a library lists everything react-native exports. Nothing in
// Rally uses it, and the warning only shows in development builds, where it covered the tab bar. Hide just that message.
// Imported first in index.js, because the warning fires while Expo Router itself loads.
LogBox.ignoreLogs(['ImageBackground is deprecated']);
