import { useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useBlocks, useCreateBlock, useDeleteBlock } from '../hooks/useFacilities';
import { TIME_OPTIONS } from '../lib/courtEdit';
import { clockTime } from '../lib/courts';
import { nextDays } from '../lib/days';
import { blockBody, blockFailure, blockText, draftError } from '../lib/maintenance';
import { userMessage } from '../lib/errors';
import { Button, Card, ChipRow, ErrorView, LoadingView, Notice, Text } from './ui';

const timeChoices = TIME_OPTIONS.map((t) => ({ value: t, label: clockTime(t) }));
const endChoices = timeChoices.slice(1);
const FIRST = TIME_OPTIONS[0]!;
const LAST = TIME_OPTIONS[TIME_OPTIONS.length - 1]!;

// OWN-6: time the court cannot be booked, for repairs, a tournament or a private event. A block never cancels anyone. If a
// booking (or a request waiting for an answer) is already in that time, the block is refused and the owner decides what to do.
export function MaintenanceBlocks({ courtId }: { courtId: string }) {
  const blocks = useBlocks(courtId);
  const create = useCreateBlock(courtId);
  const remove = useDeleteBlock(courtId);
  const days = useMemo(() => nextDays().map((d) => ({ value: d.date, label: d.label })), []);
  const [open, setOpen] = useState(false);
  const [date, setDateValue] = useState(days[0]!.value);
  const [start, setStartValue] = useState('14:00');
  const [end, setEndValue] = useState('16:00');
  // A message about the last attempt is about the choice that was tried, so changing the choice clears it.
  const setDate = (value: string) => { create.reset(); setDateValue(value); };
  const setStart = (value: string) => { create.reset(); setStartValue(value); };
  const setEnd = (value: string) => { create.reset(); setEndValue(value); };
  const problem = draftError({ date, start, end }, new Date());

  const confirmRemove = (id: string, text: string) =>
    Alert.alert('Remove this block?', `${text}. Players can book that time again.`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(id) },
    ]);

  return (
    <Card>
      <Text variant="heading">Maintenance</Text>
      <Text tone="muted">Block time for repairs or events. Players cannot book blocked time. A block never cancels a booking that already exists.</Text>

      {blocks.isPending ? (
        <LoadingView label="Loading blocks" />
      ) : blocks.isError ? (
        <ErrorView error={blocks.error} onRetry={() => void blocks.refetch()} />
      ) : blocks.data.length === 0 ? (
        <Text tone="muted" variant="caption">
          Nothing is blocked.
        </Text>
      ) : (
        blocks.data.map((b) => (
          <View key={b.id} className="flex-row items-center justify-between gap-3 rounded-2xl border border-line bg-field px-4 py-3">
            <Text variant="label" className="flex-1">
              {blockText(b)}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove block, ${blockText(b)}`} disabled={remove.isPending} onPress={() => confirmRemove(b.id, blockText(b))} className="min-h-11 justify-center px-2 active:opacity-60">
              <Text variant="label" tone="danger">
                Remove
              </Text>
            </Pressable>
          </View>
        ))
      )}
      {remove.isError ? <Notice message={userMessage(remove.error)} /> : null}

      {open ? (
        <View className="gap-3 pt-1">
          <Text variant="label">Day</Text>
          <ChipRow accessibilityLabel="Day to block" options={days} value={date} onChange={setDate} />
          <Button title="All day" variant="secondary" onPress={() => { setStart(FIRST); setEnd(LAST); }} />
          <Text variant="label">From</Text>
          <ChipRow accessibilityLabel="Block starts" options={timeChoices} value={start} onChange={setStart} />
          <Text variant="label">Until</Text>
          <ChipRow accessibilityLabel="Block ends" options={endChoices} value={end} onChange={setEnd} />
          {problem ? <Notice message={problem} /> : null}
          {create.isError ? <Notice message={blockFailure(create.error)} /> : null}
          <Button
            title="Block this time"
            disabled={Boolean(problem)}
            loading={create.isPending}
            onPress={() => create.mutate(blockBody({ date, start, end }), { onSuccess: () => { setOpen(false); create.reset(); } })}
          />
          <Button title="Cancel" variant="ghost" onPress={() => { create.reset(); setOpen(false); }} />
        </View>
      ) : (
        <Button title="Block time" variant="secondary" icon="slash" onPress={() => setOpen(true)} />
      )}
    </Card>
  );
}
