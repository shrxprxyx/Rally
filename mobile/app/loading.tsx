import { View } from 'react-native';
import { Wordmark } from '../src/components/Wordmark';
import { LoadingView } from '../src/components/ui';

// Shown for a moment while the app looks for a saved session and reads the profile.
export default function Loading() {
  return (
    <View className="flex-1 items-center justify-center gap-6 bg-canvas px-5">
      <Wordmark />
      <LoadingView label="Loading your account" />
    </View>
  );
}
