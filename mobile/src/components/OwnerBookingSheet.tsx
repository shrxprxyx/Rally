import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { useOwnerBookingAction } from '../hooks/useOwnerBookings';
import { sportLabel } from '../lib/courts';
import { formatRupees } from '../lib/format';
import { ACTION_COPY, type OwnerAction, type OwnerBookingItem, bookingWhen } from '../lib/ownerBookings';
import { userMessage } from '../lib/errors';
import { Button, Icon, Notice, Text } from './ui';

type Props = { booking: OwnerBookingItem; action: OwnerAction; mutation: ReturnType<typeof useOwnerBookingAction>; onClose: () => void };

// Asks before the owner accepts, declines or cancels, says what the player gets back, and then shows what happened. Declining
// and cancelling refund the player in full, whatever the time (SRS 4.1), and the sheet says so before the owner confirms.
export function OwnerBookingSheet({ booking, action, mutation, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const copy = ACTION_COPY[action];
  const busy = mutation.isPending;
  const done = mutation.data;
  return (
    <Modal transparent animationType="slide" visible onRequestClose={busy ? undefined : onClose}>
      <Pressable accessibilityLabel="Close" className="flex-1 bg-black/60" onPress={busy ? undefined : onClose} />
      <View className="gap-4 rounded-t-[28px] border-t border-line bg-surface px-5 pt-6" style={{ paddingBottom: insets.bottom + 24 }}>
        {done ? (
          <>
            <View className="items-center gap-2">
              <Icon name="check-circle" size={32} tone="successSoftFg" />
              <Text variant="title" className="text-center">
                Done
              </Text>
              <Text tone="muted" className="text-center">
                {copy.done(booking, done)} This is a simulated payment.
              </Text>
            </View>
            <Button title="Done" onPress={onClose} />
          </>
        ) : (
          <>
            <Text variant="title">{copy.title}</Text>
            <View className="gap-1">
              <Text variant="heading">{booking.player.name}</Text>
              <Text tone="muted">
                {booking.courtName}
                {booking.sport ? ` · ${sportLabel(booking.sport)}` : ''}
              </Text>
              <Text tone="muted">{bookingWhen(booking)}</Text>
              <Text tone="muted">Paid {formatRupees(booking.amountPaise)}</Text>
            </View>
            <View className="rounded-2xl border border-line bg-field p-4">
              <Text>{copy.body(booking)}</Text>
            </View>
            {mutation.isError ? <Notice message={userMessage(mutation.error)} /> : null}
            <Button title={copy.confirm} variant={copy.danger ? 'danger' : 'primary'} loading={busy} onPress={() => mutation.mutate({ id: booking.id, action })} />
            <Button title="Go back" variant="secondary" disabled={busy} onPress={onClose} />
          </>
        )}
      </View>
    </Modal>
  );
}
