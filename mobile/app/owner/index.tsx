import { View } from 'react-native';
import { Avatar, Button, Card, Screen, Text } from '../../src/components/ui';
import { useAuth } from '../../src/providers/AuthProvider';

// The owner has no profile tab, so signing out lives on the dashboard.
export default function Dashboard() {
  const { profile, signOut } = useAuth();
  const name = profile?.name ?? '';
  return (
    <Screen top>
      <View className="flex-row items-center justify-between">
        <Text variant="title" accessibilityRole="header">
          Dashboard
        </Text>
        <Avatar name={name} />
      </View>
      <Card>
        <Text tone="muted">Your earnings and bookings will be here.</Text>
      </Card>
      <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}
