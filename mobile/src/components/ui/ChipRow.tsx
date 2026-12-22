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
  // first draws, and whenever the choice changes. A chip that is already fully in view leaves the row where it is.
  const scroll = useRef<ElementRef<typeof ScrollView>>(null);
  const chips = useRef<Record<string, { x: number; width: number }>>({});
  const viewport = useRef(0);
  const offset = useRef(0);
  const latest = useRef(value);
  latest.current = value;
  const MARGIN = 20;
  const reveal = (chip: { x: number; width: number } | undefined, animated: boolean) => {
    if (!chip || viewport.current === 0) return;
    if (chip.x < offset.current + MARGIN) scroll.current?.scrollTo({ x: Math.max(0, chip.x - MARGIN), animated });
    else if (chip.x + chip.width > offset.current + viewport.current - MARGIN) scroll.current?.scrollTo({ x: chip.x + chip.width - viewport.current + MARGIN, animated });
  };
  useEffect(() => reveal(chips.current[value], true), [value]);

  return (
    <ScrollView
      ref={scroll}
      onLayout={(e) => {
        viewport.current = e.nativeEvent.layout.width;
        reveal(chips.current[latest.current], false);
      }}
      onScroll={(e) => {
        offset.current = e.nativeEvent.contentOffset.x;
      }}
      scrollEventThrottle={16}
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
              chips.current[option.value] = { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width };
              if (option.value === latest.current) reveal(chips.current[option.value], false);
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
