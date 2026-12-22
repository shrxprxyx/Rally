import { type ElementRef, useEffect, useRef } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { cx } from './cx';
import { Text } from './Text';

type Option<T extends string> = { value: T; label: string };

// One choice out of several, in a row that scrolls sideways: the sport filter, the price filter, the day of a booking.
// The SegmentedControl is for two to four short choices that fit the width. This is for more, or longer, ones.
export function ChipRow<T extends string>({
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
  // The selected chip may start off screen (a default time of 6 pm in a row that begins at 6 am), so the row scrolls to it: when it
  // first draws, and whenever the choice changes.
  const scroll = useRef<ElementRef<typeof ScrollView>>(null);
  const positions = useRef<Record<string, number>>({});
  const latest = useRef(value);
  latest.current = value;
  const reveal = (x: number | undefined, animated: boolean) => {
    if (x !== undefined) scroll.current?.scrollTo({ x: Math.max(0, x - 20), animated });
  };
  useEffect(() => reveal(positions.current[value], true), [value]);

  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      contentContainerClassName="gap-2 px-5"
      // The row runs to the screen edges, so it can sit inside a padded screen without clipping at the margin.
      className="-mx-5 grow-0"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            onLayout={(e) => {
              positions.current[option.value] = e.nativeEvent.layout.x;
              if (option.value === latest.current) reveal(e.nativeEvent.layout.x, false);
            }}
            className={cx('min-h-11 justify-center rounded-full border px-4', selected ? 'border-fg bg-brand-soft' : 'border-line bg-surface active:opacity-60')}
          >
            <Text variant="label" tone={selected ? 'default' : 'muted'}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
