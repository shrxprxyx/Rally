import { Stack } from 'expo-router';
import { useStackOptions } from '../../src/theme/navigation';

export default function DebugLayout() {
  return <Stack screenOptions={useStackOptions()} />;
}
