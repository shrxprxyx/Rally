import { Pressable, View } from 'react-native';
import { formatRupees, formatTimeRange } from '../lib/format';
import type { SlotView } from '../lib/slots';
import { cx } from './ui/cx';
import { Text } from './ui';

// A day's slots as a grid of times. A free slot shows its start and price and can be chosen. A taken slot is dimmed and says
// "Taken", so it never depends on colour alone. A slot with no price for the chosen sport says "Not offered".
export function SlotGrid({ slots, onSelect }: { slots: SlotView[]; onSelect?: (slot: SlotView) => void }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {slots.map((slot) => {
        const free = slot.status === 'free';
        const detail = free ? formatRupees(slot.pricePaise ?? 0) : slot.status === 'taken' ? 'Taken' : 'Not offered';
        return (
          <Pressable
            key={slot.startTime}
            disabled={!free || !onSelect}
            accessibilityRole="button"
            accessibilityLabel={`${formatTimeRange(slot.startTime, slot.endTime)}, ${detail}`}
            accessibilityState={{ disabled: !free }}
            onPress={() => onSelect?.(slot)}
            // Three to a row: a third of the width, less the gaps.
            className={cx('min-h-[64px] w-[31.5%] items-center justify-center rounded-2xl border px-2 py-2', free ? 'border-line-strong bg-surface active:bg-field' : 'border-line bg-canvas opacity-50')}
          >
            <Text variant="label" className={free ? undefined : 'line-through'}>
              {slot.label}
            </Text>
            <Text variant="caption" tone="muted">
              {detail}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
