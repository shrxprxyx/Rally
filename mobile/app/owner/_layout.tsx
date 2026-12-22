import { Stack } from 'expo-router';
import { useStackOptions } from '../../src/theme/navigation';

// Becomes the tab layout in part 8f. Until then the home screen is the only screen.
export default function Layout() {
  return <Stack screenOptions={{ ...useStackOptions(), headerShown: false }} />;
}
