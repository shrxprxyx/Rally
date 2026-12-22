import { ActivityIndicator, Pressable, Text } from 'react-native';
import { cx } from './cx';

type Variant = 'primary' | 'secondary' | 'danger';

const SURFACE: Record<Variant, string> = {
  primary: 'bg-emerald-700',
  secondary: 'border border-slate-400 bg-white',
  danger: 'bg-red-600',
};
const LABEL: Record<Variant, string> = { primary: 'text-white', secondary: 'text-slate-900', danger: 'text-white' };
const SPINNER: Record<Variant, string> = { primary: '#ffffff', secondary: '#0f172a', danger: '#ffffff' };

type Props = {
  title: string;
  onPress: () => void;
  variant?: Variant;
  // Shows a spinner and ignores presses until the work is done, so a double tap cannot book or pay twice.
  loading?: boolean;
  disabled?: boolean;
  // Read by the screen reader instead of the title, for when the title alone is not enough ("Cancel booking").
  accessibilityLabel?: string;
  testID?: string;
};

// At least 48 dp tall, which is the touch size Android recommends. White text on these backgrounds is 4.8:1 or better.
export function Button({ title, onPress, variant = 'primary', loading = false, disabled = false, accessibilityLabel, testID }: Props) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      className={cx('min-h-12 flex-row items-center justify-center gap-2 rounded-xl px-5 py-3 active:opacity-80', SURFACE[variant], disabled && 'opacity-50')}
    >
      {loading && <ActivityIndicator color={SPINNER[variant]} />}
      <Text className={cx('text-base font-semibold', LABEL[variant])}>{title}</Text>
    </Pressable>
  );
}
