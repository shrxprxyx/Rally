import { Pressable, Text, View } from 'react-native';
import { cx } from './cx';

type Option<T extends string> = { value: T; label: string };

// A small set of exclusive choices side by side: the role at sign-up, a sport filter, the theme. Not for more than four.
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} className="flex-row gap-1 rounded-[14px] border border-line bg-field p-1">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            className={cx('min-h-11 flex-1 items-center justify-center rounded-[10px] px-3', selected ? 'bg-brand-soft' : 'active:opacity-60')}
          >
            <Text className={cx('text-[14px] leading-[20px]', selected ? 'font-sans-semibold text-brand-soft-fg' : 'font-sans-medium text-fg-muted')}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
