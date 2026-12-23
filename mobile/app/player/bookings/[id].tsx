import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { CancelSheet } from '../../../src/components/CancelSheet';
import { DirectionsButton } from '../../../src/components/DirectionsButton';
import { Badge, Button, Card, ErrorView, LoadingView, Notice, Screen, Text } from '../../../src/components/ui';
import { useBooking, useCancelBooking } from '../../../src/hooks/useBookings';
import { useCourt } from '../../../src/hooks/useCourt';
import { type BookingItem, canCancel, statusBadge } from '../../../src/lib/bookings';
import { sportLabel } from '../../../src/lib/courts';
import { formatDate, formatDateTime, formatRupees, formatTimeRange } from '../../../src/lib/format';
import { RULES } from '@rally/shared';

export default function BookingDetailsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const booking = useBooking(id);
  if (booking.isPending) return <Screen top><LoadingView label="Loading your booking" /></Screen>;
  if (booking.isError) return <Screen top><ErrorView error={booking.error} onRetry={() => void booking.refetch()} /></Screen>;
  return <BookingDetails booking={booking.data} />;
}

// BKG-4: one booking: what, when and what it cost, its status, the court's directions, and cancel.
function BookingDetails({ booking }: { booking: BookingItem }) {
  const router = useRouter();
  const court = useCourt(booking.courtId);
  const cancel = useCancelBooking();
  const [openedAt, setOpenedAt] = useState<Date | null>(null);
  const badge = statusBadge(booking.status);
  // Judged when the screen draws. A booking that starts while the screen is open still answers with BOOKING_STARTED if cancelled.
  const cancellable = canCancel(booking, new Date());

  const closeSheet = () => {
    setOpenedAt(null);
    cancel.reset();
  };

  return (
    <Screen top>
      <Button title="Back to bookings" variant="ghost" icon="arrow-left" onPress={() => router.replace('/player/bookings')} />
      <View className="gap-2">
        <Text variant="title" accessibilityRole="header">
          {booking.courtName}
        </Text>
        <View className="flex-row">
          <Badge label={badge.label} tone={badge.tone} />
        </View>
      </View>

      {booking.status === 'pending' ? (
        <Notice tone="info" message={`Waiting for the owner. They have ${RULES.booking.approvalExpiryMinutes} minutes from when you booked. You get everything back if they decline or do not answer.`} />
      ) : null}

      <Card>
        <Row label="Date" value={formatDate(booking.startTime, { year: true })} />
        <Row label="Time" value={formatTimeRange(booking.startTime, booking.endTime)} />
        {booking.sport ? <Row label="Sport" value={sportLabel(booking.sport)} /> : null}
        <Row label="Paid" value={formatRupees(booking.amountPaise)} />
        <Row label="Booked" value={formatDateTime(booking.createdAt)} />
        <Text variant="caption" tone="muted">
          Simulated payment.
        </Text>
      </Card>

      {court.data ? (
        <Card>
          <Text variant="heading">{court.data.facility.name}</Text>
          <Text tone="muted">{court.data.facility.address}</Text>
          <DirectionsButton lat={court.data.facility.location.lat} lng={court.data.facility.location.lng} />
        </Card>
      ) : null}

      {cancellable ? <Button title="Cancel booking" variant="danger" onPress={() => setOpenedAt(new Date())} /> : null}

      {openedAt ? <CancelSheet booking={booking} openedAt={openedAt} cancel={cancel} onClose={closeSheet} /> : null}
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between gap-4">
      <Text tone="muted">{label}</Text>
      <Text className="flex-shrink text-right">{value}</Text>
    </View>
  );
}
