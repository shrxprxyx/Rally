import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { clockTime } from '../lib/courts';
import { DEFAULT_DAY, SLOT_OPTIONS, TIME_OPTIONS, WEEK_ORDER, type DayHours, type WeekHours, copyToAll, dayError, dayName, daySummary } from '../lib/courtEdit';
import { Button, ChipRow, Icon, Text } from './ui';

const timeChoices = (current: string) => (TIME_OPTIONS.includes(current) ? TIME_OPTIONS : [...TIME_OPTIONS, current].sort()).map((t) => ({ value: t, label: clockTime(t) }));
const slotChoices = (current: number) => (SLOT_OPTIONS.includes(current) ? SLOT_OPTIONS : [...SLOT_OPTIONS, current].sort((a, b) => a - b)).map((m) => ({ value: String(m), label: `${m} min` }));

// Seven rows, Monday first. Tap a day to open it, change when it opens, closes and how long a slot is, or close it. A day with
// no hours is closed and has no slots. "Use these hours every day" copies one day to the whole week.
export function HoursEditor({ week, onChange }: { week: WeekHours; onChange: (week: WeekHours) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const setDay = (weekday: number, day: DayHours | null) => onChange({ ...week, [weekday]: day });

  return (
    <View className="gap-2">
      {WEEK_ORDER.map((weekday) => {
        const day = week[weekday] ?? null;
        const expanded = open === weekday;
        const problem = day ? dayError(day) : undefined;
        return (
          <View key={weekday} className="rounded-2xl border border-line bg-field">
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              accessibilityLabel={`${dayName(weekday)}, ${daySummary(day)}`}
              onPress={() => setOpen(expanded ? null : weekday)}
              className="min-h-14 flex-row items-center justify-between gap-3 px-4 py-3 active:opacity-60"
            >
              <View className="flex-1">
                <Text variant="label">{dayName(weekday)}</Text>
                <Text variant="caption" tone={problem ? 'danger' : 'muted'}>
                  {problem ?? daySummary(day)}
                </Text>
              </View>
              <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={18} tone="fgMuted" />
            </Pressable>
            {expanded ? (
              <View className="gap-3 px-4 pb-4">
                {day ? (
                  <>
                    <Text variant="label">Opens</Text>
                    <ChipRow accessibilityLabel={`${dayName(weekday)} opens`} options={timeChoices(day.opensAt)} value={day.opensAt} onChange={(opensAt) => setDay(weekday, { ...day, opensAt })} />
                    <Text variant="label">Closes</Text>
                    <ChipRow accessibilityLabel={`${dayName(weekday)} closes`} options={timeChoices(day.closesAt)} value={day.closesAt} onChange={(closesAt) => setDay(weekday, { ...day, closesAt })} />
                    <Text variant="label">Slot length</Text>
                    <ChipRow accessibilityLabel={`${dayName(weekday)} slot length`} options={slotChoices(day.slotMinutes)} value={String(day.slotMinutes)} onChange={(m) => setDay(weekday, { ...day, slotMinutes: Number(m) })} />
                    <Button title="Use these hours every day" variant="secondary" onPress={() => onChange(copyToAll(day))} />
                    <Button title={`Close on ${dayName(weekday)}s`} variant="ghost" onPress={() => setDay(weekday, null)} />
                  </>
                ) : (
                  <Button title={`Open on ${dayName(weekday)}s`} variant="secondary" onPress={() => setDay(weekday, { ...DEFAULT_DAY })} />
                )}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
