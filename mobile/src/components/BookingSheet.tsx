import type { Sport } from '@rally/shared';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWallet } from '../hooks/useWallet';
import type { useBook } from '../hooks/useBook';
import { balanceAfter, bookingOutcome, cannotAfford, classifyBookingError } from '../lib/booking';
import { bookingInput } from '../lib/booking';
import { sportLabel } from '../lib/courts';
import { formatDate, formatRupees, formatTimeRange } from '../lib/format';
import type { SlotView } from '../lib/slots';
import { Badge, Button, Icon, Notice, Text } from './ui';

type Props = {
  court: { id: string; name: string };
  sport: Sport;
  slot: SlotView;
  // The booking request, owned by the screen so that its idempotency key outlives this sheet.
  book: ReturnType<typeof useBook>;
  onClose: () => void;
  onAddMoney: () => void;
  onViewBookings: () => void;
};

// The confirm sheet (BKG-1): what is being booked, what it costs and what is left in the wallet, then each way it can end. The
// money is simulated and the sheet says so.
export function BookingSheet({ court, sport, slot, book, onClose, onAddMoney, onViewBookings }: Props) {
  const insets = useSafeAreaInsets();
  const wallet = useWallet();
  const balance = wallet.data?.pages[0]?.balancePaise;
  const price = slot.pricePaise ?? 0;
  const failure = book.isError ? classifyBookingError(book.error) : null;
  const short = failure?.kind === 'balance' || cannotAfford(balance, price);
  const left = balanceAfter(balance, price);

  return (
    <Modal transparent animationType="slide" onRequestClose={book.isPending ? undefined : onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={book.isPending ? undefined : onClose} className="flex-1 bg-canvas/70" />
      <View className="gap-4 rounded-t-[28px] border-t border-line bg-surface px-5 pt-5" style={{ paddingBottom: insets.bottom + 20 }}>
        {book.isSuccess ? (
          <Done booking={book.data} onClose={onClose} onViewBookings={onViewBookings} />
        ) : (
          <>
            <View className="gap-2">
              <Text variant="title" accessibilityRole="header">
                Confirm booking
              </Text>
              <Badge label="Simulated payment" tone="info" />
            </View>

            <View className="gap-2">
              <Row label="Court" value={court.name} />
              <Row label="Sport" value={sportLabel(sport)} />
              <Row label="When" value={`${formatDate(slot.startTime)}, ${formatTimeRange(slot.startTime, slot.endTime)}`} />
              <Row label="Price" value={formatRupees(price)} strong />
              <Row label="Wallet balance" value={balance === undefined ? 'Checking' : formatRupees(balance)} />
              {left !== null && left >= 0 ? <Row label="Balance after" value={formatRupees(left)} /> : null}
            </View>

            {failure && failure.kind !== 'balance' ? <Notice message={failure.message} /> : null}
            {short ? <Notice message={`Your balance is ${balance === undefined ? 'too low' : formatRupees(balance)}. This booking costs ${formatRupees(price)}.`} /> : null}

            {short ? (
              <Button title="Add money" icon="plus" onPress={onAddMoney} />
            ) : failure?.kind === 'taken' || failure?.kind === 'refused' ? (
              <Button title="Choose another time" onPress={onClose} />
            ) : (
              <Button
                title={failure?.kind === 'network' ? 'Try again' : `Confirm and pay ${formatRupees(price)}`}
                onPress={() => book.mutate(bookingInput(court.id, sport, slot))}
                loading={book.isPending}
              />
            )}
            <Button title="Cancel" variant="ghost" onPress={onClose} disabled={book.isPending} />
          </>
        )}
      </View>
    </Modal>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center justify-between gap-4">
      <Text tone="muted">{label}</Text>
      <Text variant={strong ? 'heading' : 'label'} className="flex-1 text-right">
        {value}
      </Text>
    </View>
  );
}

function Done({ booking, onClose, onViewBookings }: { booking: NonNullable<Props['book']['data']>; onClose: () => void; onViewBookings: () => void }) {
  const outcome = bookingOutcome(booking);
  return (
    <View className="gap-4">
      <View className="items-center gap-3 pt-2">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-success-soft">
          <Icon name={booking.status === 'pending' ? 'clock' : 'check'} size={26} tone="successSoftFg" />
        </View>
        <Text variant="title" className="text-center" accessibilityRole="header">
          {outcome.title}
        </Text>
        <Text tone="muted" className="text-center">
          {outcome.message}
        </Text>
      </View>
      <Button title="View my bookings" onPress={onViewBookings} />
      <Button title="Done" variant="ghost" onPress={onClose} />
    </View>
  );
}
