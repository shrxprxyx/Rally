// The app's entry. The log filter has to be in place before Expo Router loads, because the warning it hides fires on startup.
import './src/lib/ignoreLogs';
import 'expo-router/entry';
