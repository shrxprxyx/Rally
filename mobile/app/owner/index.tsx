import { View } from 'react-native';
import { Wordmark } from '../../src/components/Wordmark';
import { Button, Card, Screen, Text } from '../../src/components/ui';
import { useAuth } from '../../src/providers/AuthProvider';

// A landing place for the owner until the tab screens are built (parts 9 and 10). Signing out lives here for now.
export default function OwnerHome() {
  const { profile, signOut } = useAuth();
  return (
    <Screen top>
      <View className="pt-6">
        <Wordmark />
      </View>
      <Card>
        <Text variant="caption" tone="muted">
          Dashboard
        </Text>
        <Text variant="title">Hello, {profile?.name}</Text>
        <Text tone="muted">Your facilities, courts and bookings will be here.</Text>
      </Card>
      <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}
