import type { ReactNode } from 'react';
import { Text } from './ui';

// A sentence with an action at the end, like "Don't have an account? Create one": muted words, then the action in bold white.
export function LinkLine({ children, action, onPress }: { children: ReactNode; action: string; onPress: () => void }) {
  return (
    <Text tone="muted" className="text-center">
      {children}{' '}
      <Text accessibilityRole="link" onPress={onPress} className="font-sans-semibold text-fg">
        {action}
      </Text>
    </Text>
  );
}
