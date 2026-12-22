import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { cx } from './cx';

type Props = {
  children: ReactNode;
  // Makes the whole card a button, for list rows that open a detail screen.
  onPress?: () => void;
  // What the screen reader says for a tappable card. Without it, it reads out the card's text in order.
  accessibilityLabel?: string;
  // Turn off the card's own padding when the content brings its own, such as the loading, empty and error views.
  padded?: boolean;
  className?: string;
  testID?: string;
};

// A raised surface: the card colour with a hairline border, and no shadow. On a dark screen a shadow does nothing,
// and a border works the same in both themes.
const BASE = 'rounded-3xl border border-line bg-surface';

export function Card({ children, onPress, accessibilityLabel, padded = true, className, testID }: Props) {
  const base = cx(BASE, padded && 'gap-2 p-5');
  if (!onPress) {
    return (
      <View testID={testID} className={cx(base, className)}>
        {children}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} testID={testID} className={cx(base, 'active:bg-field', className)}>
      {children}
    </Pressable>
  );
}
