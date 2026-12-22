import { Pressable, View } from 'react-native';
import { Icon, Text } from './ui';

// The mark: an icon in a rounded box, then RALLY in small spaced capitals. A long press opens the hidden debug screens when
// `onLongPress` is given. It is not announced as a button: it is only a name, and the debug entrance is not for most people.
export function Wordmark({ onLongPress }: { onLongPress?: () => void }) {
  return (
    <Pressable onLongPress={onLongPress} delayLongPress={1200} accessible={false} importantForAccessibility="no-hide-descendants">
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface">
          <Icon name="target" size={20} />
        </View>
        <Text className="font-sans-bold text-[14px] leading-[18px]" style={{ letterSpacing: 3.6 }}>
          RALLY
        </Text>
      </View>
    </Pressable>
  );
}
