import { Pressable } from 'react-native';
import { Text } from './ui';

// "Rally" with a brand-coloured full stop. A long press opens the hidden debug screens when `onLongPress` is given.
// It is not announced as a button: it is only a name, and the debug entrance is not for most people.
export function Wordmark({ onLongPress }: { onLongPress?: () => void }) {
  return (
    <Pressable onLongPress={onLongPress} delayLongPress={1200} accessible={false} importantForAccessibility="no-hide-descendants">
      <Text variant="display" className="text-[40px] leading-[44px]" accessibilityRole="text">
        Rally
        <Text variant="display" tone="brand" className="text-[40px] leading-[44px]">
          .
        </Text>
      </Text>
    </Pressable>
  );
}
