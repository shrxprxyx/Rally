import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

type Props = {
  children: ReactNode;
  // Makes the whole card a button, for list rows that open a detail screen.
  onPress?: () => void;
  // What the screen reader says for a tappable card. Without it, it reads out the card's text in order.
  accessibilityLabel?: string;
  testID?: string;
};

const BASE = 'gap-2 rounded-2xl border border-slate-200 bg-white p-4';

export function Card({ children, onPress, accessibilityLabel, testID }: Props) {
  if (!onPress) {
    return (
      <View testID={testID} className={BASE}>
        {children}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} testID={testID} className={`${BASE} active:bg-slate-50`}>
      {children}
    </Pressable>
  );
}
