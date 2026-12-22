import { ActivityIndicator, Pressable, Text } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { cx } from './cx';
import { Icon, type IconName, type IconTone } from './Icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

// Container, label and icon colour for each variant. The pairs are checked for contrast in theme/tokens.spec.ts.
// The main action is white on the dark screen, the quieter one is a dark panel with a hairline border.
const LOOK: Record<Variant, { box: string; label: string; icon: IconTone }> = {
  primary: { box: 'bg-brand', label: 'text-on-brand', icon: 'onBrand' },
  secondary: { box: 'border border-line bg-field', label: 'text-fg', icon: 'fg' },
  ghost: { box: 'bg-transparent', label: 'text-fg-muted', icon: 'fgMuted' },
  danger: { box: 'bg-danger', label: 'text-on-danger', icon: 'onDanger' },
};

type Props = {
  title: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  // Shows a spinner and ignores presses until the work is done, so a double tap cannot book or pay twice.
  loading?: boolean;
  disabled?: boolean;
  // Read by the screen reader instead of the title, for when the title alone is not enough ("Cancel booking").
  accessibilityLabel?: string;
  testID?: string;
};

// 52 dp tall, which is above the 48 dp Android asks for, and as wide as the space it is given.
export function Button({ title, onPress, variant = 'primary', icon, loading = false, disabled = false, accessibilityLabel, testID }: Props) {
  const { colors } = useTheme();
  const look = LOOK[variant];
  const inactive = disabled || loading;
  const spinner = variant === 'primary' ? colors.onBrand : variant === 'danger' ? colors.onDanger : colors.fg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      className={cx('min-h-[52px] flex-row items-center justify-center gap-2 rounded-[14px] px-5 active:opacity-80', look.box, disabled && 'opacity-40')}
    >
      {loading ? <ActivityIndicator color={spinner} /> : icon ? <Icon name={icon} size={18} tone={look.icon} /> : null}
      <Text className={cx('font-sans-semibold text-[16px] leading-[20px]', look.label)} style={{ letterSpacing: -0.1 }}>
        {title}
      </Text>
    </Pressable>
  );
}
