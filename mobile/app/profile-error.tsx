import { View } from 'react-native';
import { Wordmark } from '../src/components/Wordmark';
import { Button, ErrorView, Screen } from '../src/components/ui';
import { useAuth } from '../src/providers/AuthProvider';

// Signed in, but the profile could not be read: no connection, or the server is down. This is not the setup screen,
// because the account may well have a profile. Try again, or sign out.
export default function ProfileError() {
  const { profileError, retryProfile, signOut } = useAuth();
  return (
    <Screen top scroll={false}>
      <View className="pt-10">
        <Wordmark />
      </View>
      <ErrorView error={profileError} onRetry={retryProfile} />
      <Button title="Sign out" variant="ghost" onPress={() => void signOut()} />
    </Screen>
  );
}
