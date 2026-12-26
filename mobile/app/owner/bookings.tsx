import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OwnerBookingSheet } from '../../src/components/OwnerBookingSheet';
import { Badge, Button, Card, ChipRow, EmptyView, ErrorView, LoadingView, Text } from '../../src/components/ui';
import { useOwnerBookingAction, useOwnerBookings, useOwnerCourtOptions } from '../../src/hooks/useOwnerBookings';
import { sportLabel } from '../../src/lib/courts';
import { nextDays } from '../../src/lib/days';
import { formatRupees } from '../../src/lib/format';
import { ACTION_COPY, NO_FILTERS, type OwnerAction, type OwnerBookingItem, type OwnerFilters, STATUS_FILTERS, actionsFor, answerNote, bookingWhen, isFiltered, ownerStatusBadge } from '../../src/lib/ownerBookings';
import { useTheme } from '../../src/theme/ThemeProvider';

// OWN-7 and OWN-8: bookings on the owner's courts. Requests waiting for an answer can be accepted or declined, and a confirmed
// booking can be cancelled. Declining and cancelling refund the player in full.
export default function OwnerBookings() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const [filters, setFilters] = useState<OwnerFilters>(NO_FILTERS);
  const bookings = useOwnerBookings(filters);
  const courtOptions = useOwnerCourtOptions();
  const action = useOwnerBookingAction();
  const [open, setOpen] = useState<{ booking: OwnerBookingItem; action: OwnerAction } | null>(null);

  // A player may have booked, or a request may have run out of time, since the owner last looked.
  const { refetch } = bookings;
  useFocusEffect(useCallback(() => void refetch(), [refetch]));
  const items = useMemo(() => bookings.data?.pages.flatMap((p) => p.items) ?? [], [bookings.data]);
  const dayChoices = useMemo(() => [{ value: 'any', label: 'Any day' }, ...nextDays().map((d) => ({ value: d.date, label: d.label }))], []);
  const courtChoices = useMemo(() => [{ value: 'all', label: 'All courts' }, ...courtOptions], [courtOptions]);
  const now = new Date();

  const close = () => {
    setOpen(null);
    action.reset();
  };

  return (
    <>
      <FlatList
        data={items}
        keyExtractor={(b) => b.id}
        className="flex-1 bg-canvas"
        contentContainerClassName="gap-4 px-5"
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }}
        ListHeaderComponent={
          <View className="gap-3 pb-1">
            <Text variant="title" accessibilityRole="header">
              Bookings
            </Text>
            <ChipRow accessibilityLabel="Status" options={STATUS_FILTERS} value={filters.status} onChange={(status) => setFilters((f) => ({ ...f, status }))} />
            <ChipRow accessibilityLabel="Day" options={dayChoices} value={filters.date} onChange={(date) => setFilters((f) => ({ ...f, date }))} />
            {courtOptions.length > 1 ? <ChipRow accessibilityLabel="Court" options={courtChoices} value={filters.courtId} onChange={(courtId) => setFilters((f) => ({ ...f, courtId }))} /> : null}
          </View>
        }
        renderItem={({ item }) => <BookingRow booking={item} now={now} onAction={(a) => setOpen({ booking: item, action: a })} />}
        ListEmptyComponent={
          bookings.isPending ? (
            <LoadingView label="Loading bookings" />
          ) : bookings.isError ? (
            <ErrorView error={bookings.error} onRetry={() => void bookings.refetch()} />
          ) : isFiltered(filters) ? (
            <EmptyView icon="filter" title="Nothing matches" message="Try another status, day or court." actionLabel="Clear filters" onAction={() => setFilters(NO_FILTERS)} />
          ) : (
            <EmptyView icon="calendar" title="No bookings yet" message="Bookings on your courts show up here. Players can book once your facility is verified and a court has hours and prices." />
          )
        }
        ListFooterComponent={bookings.isFetchingNextPage ? <ActivityIndicator color={colors.fg} /> : undefined}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (bookings.hasNextPage && !bookings.isFetchingNextPage) void bookings.fetchNextPage();
        }}
        refreshControl={<RefreshControl refreshing={bookings.isRefetching && !bookings.isFetchingNextPage} onRefresh={() => void bookings.refetch()} tintColor={colors.fg} />}
      />
      {open ? <OwnerBookingSheet booking={open.booking} action={open.action} mutation={action} onClose={close} /> : null}
    </>
  );
}

function BookingRow({ booking, now, onAction }: { booking: OwnerBookingItem; now: Date; onAction: (action: OwnerAction) => void }) {
  const badge = ownerStatusBadge(booking.status);
  const note = answerNote(booking, now);
  const actions = actionsFor(booking, now);
  return (
    <Card>
      <View className="flex-row items-start justify-between gap-3">
        <Text variant="heading" className="flex-1">
          {booking.player.name}
        </Text>
        <Badge label={badge.label} tone={badge.tone} />
      </View>
      <Text tone="muted">{bookingWhen(booking)}</Text>
      <Text variant="caption" tone="muted">
        {[booking.courtName, booking.sport ? sportLabel(booking.sport) : null, formatRupees(booking.amountPaise)].filter(Boolean).join(' · ')}
      </Text>
      {note ? (
        <Text variant="caption" tone={note.startsWith('Time') ? 'danger' : 'default'}>
          {note}
        </Text>
      ) : null}
      {actions.length > 0 ? (
        <View className="flex-row gap-3 pt-2">
          {actions.map((a) => (
            <View key={a} className="flex-1">
              <Button title={a === 'approve' ? 'Accept' : a === 'reject' ? 'Decline' : 'Cancel booking'} variant={a === 'approve' ? 'primary' : 'secondary'} accessibilityLabel={`${ACTION_COPY[a].confirm}, ${booking.player.name}`} onPress={() => onAction(a)} />
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
