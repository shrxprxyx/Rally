import { Stack } from 'expo-router';
import { useStackOptions } from '../../src/theme/navigation';

export default function AuthLayout() {
  return <Stack screenOptions={{ ...useStackOptions(), headerShown: false }} />;
}
