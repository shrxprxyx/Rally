import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { useCancelBooking } from '../hooks/useBookings';
import { type BookingItem, cancelledMessage, refundIfCancelled, refundReason } from '../lib/bookings';
import { sportLabel } from '../lib/courts';
import { userMessage } from '../lib/errors';
import { formatDate, formatRupees, formatTimeRange } from '../lib/format';
import { Button, Icon, Notice, Text } from './ui';

type Props = {
  booking: BookingItem;
  // When the player opened the sheet. The refund shown is worked out for this moment, so it does not change under their finger.
  openedAt: Date;
  cancel: ReturnType<typeof useCancelBooking>;
  onClose: () => void;
};

// BKG-4: the refund comes first, then the question. The figure is the API's own rule (refundAmount in @rally/shared). What was
// actually refunded is read from the API's answer afterwards, so if the clock crossed a boundary meanwhile the sheet shows the truth.
export function CancelSheet({ booking, openedAt, cancel, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const refund = refundIfCancelled(booking, openedAt);
  const done = cancel.data;
  const busy = cancel.isPending;
  return (
    <Modal transparent animationType="slide" visible onRequestClose={busy ? undefined : onClose}>
      <Pressable accessibilityLabel="Close" className="flex-1 bg-black/60" onPress={busy ? undefined : onClose} />
      <View className="gap-4 rounded-t-[28px] border-t border-line bg-surface px-5 pt-6" style={{ paddingBottom: insets.bottom + 24 }}>
        {done ? (
          <>
            <View className="items-center gap-2">
              <Icon name="check-circle" size={32} tone="successSoftFg" />
              <Text variant="title" className="text-center">
                Booking cancelled
              </Text>
              <Text tone="muted" className="text-center">
                {cancelledMessage(done.refundPaise)}
              </Text>
            </View>
            <Button title="Done" onPress={onClose} />
          </>
        ) : (
          <>
            <Text variant="title">Cancel this booking?</Text>
            <View className="gap-1">
              <Text variant="heading">{booking.courtName}</Text>
              <Text tone="muted">
                {formatDate(booking.startTime)}, {formatTimeRange(booking.startTime, booking.endTime)}
                {booking.sport ? ` · ${sportLabel(booking.sport)}` : ''}
              </Text>
            </View>
            <View className="gap-1 rounded-2xl border border-line bg-field p-4">
              <View className="flex-row items-center justify-between">
                <Text tone="muted">You paid</Text>
                <Text>{formatRupees(booking.amountPaise)}</Text>
              </View>
              <View className="flex-row items-center justify-between">
                <Text variant="heading">You get back</Text>
                <Text variant="heading" testID="refund-amount">
                  {formatRupees(refund)}
                </Text>
              </View>
              <Text variant="caption" tone="muted">
                {booking.status === 'pending' ? 'You are cancelling before the owner answered. ' : ''}
                {refundReason(booking, openedAt)} This is a simulated payment.
              </Text>
            </View>
            {cancel.isError ? <Notice message={userMessage(cancel.error)} /> : null}
            <Button title="Cancel booking" variant="danger" loading={busy} onPress={() => cancel.mutate(booking.id)} />
            <Button title="Keep booking" variant="secondary" disabled={busy} onPress={onClose} />
          </>
        )}
      </View>
    </Modal>
  );
}
