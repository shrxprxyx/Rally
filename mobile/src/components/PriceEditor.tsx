import type { Sport } from '@rally/shared';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { clockTime, sportLabel } from '../lib/courts';
import { END_OF_DAY, type PriceLine, TIME_OPTIONS, WEEK_ORDER, dayShort, lineText, priceText, rupeesToPaise } from '../lib/courtEdit';
import { Button, Card, ChipRow, Input, Text } from './ui';

const timeChoices = TIME_OPTIONS.map((t) => ({ value: t, label: clockTime(t) }));
const endChoices = [...timeChoices.slice(1), { value: END_OF_DAY, label: 'End of day' }];

// The court's prices as lines: a sport, some days, a time range and a price. A court usually has one price all day, and a dearer
// one for the evening, so a line is "Monday to Friday, 6:00 am to 6:00 pm, ₹500". Slots no line covers cannot be booked, and the
// screen above this says which.
export function PriceEditor({ sports, lines, onChange }: { sports: Sport[]; lines: PriceLine[]; onChange: (lines: PriceLine[]) => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <View className="gap-3">
      {sports.map((sport) => {
        const mine = lines.filter((l) => l.sport === sport);
        return (
          <View key={sport} className="gap-2">
            <Text variant="label">{sportLabel(sport)}</Text>
            {mine.length === 0 ? (
              <Text tone="muted" variant="caption">
                No price yet.
              </Text>
            ) : (
              mine.map((line) => (
                <View key={`${line.startTime}|${line.endTime}|${line.pricePaise}`} className="flex-row items-center justify-between gap-3 rounded-2xl border border-line bg-field px-4 py-3">
                  <View className="flex-1">
                    <Text variant="label">{priceText(line.pricePaise)}</Text>
                    <Text variant="caption" tone="muted">
                      {lineText(line)}
                    </Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${sportLabel(sport)} price, ${lineText(line)}`} onPress={() => onChange(lines.filter((l) => l !== line))} className="min-h-11 justify-center px-2 active:opacity-60">
                    <Text variant="label" tone="danger">
                      Remove
                    </Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        );
      })}
      {adding ? (
        <AddLine sports={sports} onCancel={() => setAdding(false)} onAdd={(line) => { onChange([...lines, line]); setAdding(false); }} />
      ) : (
        <Button title="Add a price" variant="secondary" icon="plus" onPress={() => setAdding(true)} />
      )}
    </View>
  );
}

function AddLine({ sports, onAdd, onCancel }: { sports: Sport[]; onAdd: (line: PriceLine) => void; onCancel: () => void }) {
  const [sport, setSport] = useState<Sport>(sports[0]!);
  const [days, setDays] = useState<number[]>([...WEEK_ORDER]);
  const [start, setStart] = useState('06:00');
  const [end, setEnd] = useState(END_OF_DAY);
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  const paise = rupeesToPaise(text);
  const error = paise === undefined ? 'Enter the price in rupees, like 500 or 350.50' : days.length === 0 ? 'Pick at least one day' : start >= end ? 'It must start before it ends' : undefined;
  const toggle = (d: number) => setDays((list) => (list.includes(d) ? list.filter((x) => x !== d) : [...list, d]));

  return (
    <Card>
      <Text variant="heading">New price</Text>
      {sports.length > 1 ? <ChipRow accessibilityLabel="Sport" options={sports.map((s) => ({ value: s, label: sportLabel(s) }))} value={sport} onChange={setSport} /> : null}
      <Text variant="label">Days</Text>
      <View className="flex-row flex-wrap gap-2">
        {WEEK_ORDER.map((d) => {
          const on = days.includes(d);
          return (
            <Pressable key={d} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={dayShort(d)} onPress={() => toggle(d)} className={`min-h-11 min-w-14 items-center justify-center rounded-full border px-3 active:opacity-60 ${on ? 'border-fg bg-brand' : 'border-line bg-field'}`}>
              <Text variant="label" tone={on ? 'onBrand' : 'default'}>
                {dayShort(d)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="label">From</Text>
      <ChipRow accessibilityLabel="Price starts" options={timeChoices} value={start} onChange={setStart} />
      <Text variant="label">Until</Text>
      <ChipRow accessibilityLabel="Price ends" options={endChoices} value={end} onChange={setEnd} />
      <Input label="Price per slot (₹)" value={text} onChangeText={setText} keyboardType="decimal-pad" error={shown ? error : undefined} />
      <Button title="Add price" onPress={() => { setShown(true); if (!error && paise !== undefined) onAdd({ sport, weekdays: [...days].sort((a, b) => WEEK_ORDER.indexOf(a as never) - WEEK_ORDER.indexOf(b as never)), startTime: start, endTime: end, pricePaise: paise }); }} />
      <Button title="Cancel" variant="ghost" onPress={onCancel} />
    </Card>
  );
}
