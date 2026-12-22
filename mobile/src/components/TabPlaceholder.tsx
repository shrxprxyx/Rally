import { Card, Screen, Text } from './ui';

// A tab that is not built yet. Parts 9 and 10 replace each use with the real screen.
export function TabPlaceholder({ title, message }: { title: string; message: string }) {
  return (
    <Screen top>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      <Card>
        <Text tone="muted">{message}</Text>
      </Card>
    </Screen>
  );
}
