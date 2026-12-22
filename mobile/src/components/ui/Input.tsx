import { type ElementRef, type Ref, useState } from 'react';
import { Pressable, TextInput, type TextInputProps, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { cx } from './cx';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

// What a ref to an input points at: the thing with `focus()`, `blur()` and so on.
export type InputHandle = ElementRef<typeof TextInput>;

type Props = Omit<TextInputProps, 'style' | 'className' | 'accessibilityLabel' | 'accessibilityHint' | 'placeholderTextColor'> & {
  // Always shown above the field and read by the screen reader. A placeholder is not a label: it disappears when typing.
  label: string;
  // What is wrong, in words the person can act on. Shown under the field in red and read after the label.
  error?: string;
  // Help that is useful before anything goes wrong, such as "At least 8 characters".
  hint?: string;
  // A small icon at the start of the field, such as a letter for an email.
  icon?: IconName;
  // Lets the screen move the cursor here, for example when Enter is pressed in the field above.
  inputRef?: Ref<InputHandle>;
};

// A dark field with a thin grey outline that turns white while typing and red when something is wrong. A password field
// gets a show and hide button.
export function Input({ label, error, hint, icon, inputRef, editable = true, secureTextEntry = false, onFocus, onBlur, ...rest }: Props) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const message = error ?? hint;
  return (
    <View className="gap-2">
      <Text variant="label">{label}</Text>
      <View
        className={cx(
          'min-h-[52px] flex-row items-center gap-3 rounded-[14px] border-[1.5px] bg-field pl-4 pr-2',
          error ? 'border-danger' : focused ? 'border-fg' : 'border-line-strong',
          !editable && 'opacity-60',
        )}
      >
        {icon ? <Icon name={icon} size={18} tone="fgMuted" /> : null}
        <TextInput
          {...rest}
          ref={inputRef}
          editable={editable}
          secureTextEntry={secureTextEntry && !revealed}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          accessibilityLabel={label}
          accessibilityHint={message}
          accessibilityState={{ disabled: !editable }}
          placeholderTextColor={colors.fgMuted}
          selectionColor={colors.fg}
          className="flex-1 py-3 font-sans text-[16px] leading-[22px] text-fg"
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
            onPress={() => setRevealed((value) => !value)}
            hitSlop={8}
            className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
          >
            <Icon name={revealed ? 'eye-off' : 'eye'} size={19} tone="fgMuted" />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" className="flex-row items-center gap-1.5">
          <Icon name="alert-circle" size={15} tone="danger" />
          <Text variant="caption" tone="danger" className="flex-1">
            {error}
          </Text>
        </View>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
