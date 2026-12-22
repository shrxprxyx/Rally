import { Text, TextInput, type TextInputProps, View } from 'react-native';
import { cx } from './cx';

type Props = Omit<TextInputProps, 'style' | 'className' | 'accessibilityLabel' | 'accessibilityHint'> & {
  // Always shown above the field and read by the screen reader. A placeholder is not a label: it disappears when typing.
  label: string;
  // What is wrong, in words the player can act on. Shown under the field in red and read after the label.
  error?: string;
  // Help that is useful before anything goes wrong, such as "At least 8 characters".
  hint?: string;
};

export function Input({ label, error, hint, editable = true, ...rest }: Props) {
  return (
    <View className="gap-1">
      <Text className="text-sm font-medium text-slate-800">{label}</Text>
      <TextInput
        {...rest}
        editable={editable}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        accessibilityState={{ disabled: !editable }}
        placeholderTextColor="#64748b"
        className={cx(
          'min-h-12 rounded-xl border bg-white px-4 py-3 text-base text-slate-900',
          error ? 'border-red-600' : 'border-slate-400',
          !editable && 'bg-slate-100 text-slate-500',
        )}
      />
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-sm text-red-700">
          {error}
        </Text>
      ) : hint ? (
        <Text className="text-sm text-slate-600">{hint}</Text>
      ) : null}
    </View>
  );
}
