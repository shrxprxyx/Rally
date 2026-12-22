import { View } from 'react-native';
import { Avatar, Button, Card, Screen, Text } from '../../src/components/ui';
import { useAuth } from '../../src/providers/AuthProvider';

export default function Profile() {
  const { profile, signOut } = useAuth();
  const name = profile?.name ?? '';
  return (
    <Screen top>
      <Text variant="title" accessibilityRole="header">
        Profile
      </Text>
      <Card>
        <View className="flex-row items-center gap-4">
          <Avatar name={name} />
          <View className="flex-1">
            <Text variant="heading">{name}</Text>
            <Text tone="muted">Player</Text>
          </View>
        </View>
      </Card>
      <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}
