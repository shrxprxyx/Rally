import { View } from 'react-native';
import { Wordmark } from '../../src/components/Wordmark';
import { Avatar, Button, Card, Screen, Text } from '../../src/components/ui';
import { useAuth } from '../../src/providers/AuthProvider';

// A landing place for the owner until the tab screens are built (parts 9 and 10). Signing out lives here for now.
export default function OwnerHome() {
  const { profile, signOut } = useAuth();
  const name = profile?.name ?? '';
  return (
    <Screen top>
      <View className="flex-row items-center justify-between">
        <Wordmark />
        <Avatar name={name} />
      </View>
      <View className="gap-1 pt-2">
        <Text variant="title">Dashboard</Text>
        <Text tone="muted">Hello, {name}</Text>
      </View>
      <Card>
        <Text tone="muted">Your facilities, courts and bookings will be here.</Text>
      </Card>
      <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}
