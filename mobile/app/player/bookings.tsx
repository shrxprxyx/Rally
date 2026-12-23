import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Card, EmptyView, ErrorView, LoadingView, SegmentedControl, Text } from '../../src/components/ui';
import { useBookings } from '../../src/hooks/useBookings';
import { type BookingItem, splitBookings, statusBadge } from '../../src/lib/bookings';
import { sportLabel } from '../../src/lib/courts';
import { formatDate, formatRupees, formatTimeRange } from '../../src/lib/format';
import { useTheme } from '../../src/theme/ThemeProvider';

type Tab = 'upcoming' | 'past';

// BKG-4: the player's bookings, upcoming and past, with a status on each. Opening one shows the details and the cancel action.
export default function Bookings() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const [tab, setTab] = useState<Tab>('upcoming');
  const bookings = useBookings();

  // Loaded again every time the tab comes into view, so a booking cancelled or answered by the owner shows its new status.
  const { refetch } = bookings;
  useFocusEffect(useCallback(() => void refetch(), [refetch]));

  const items = useMemo(() => bookings.data?.pages.flatMap((p) => p.items) ?? [], [bookings.data]);
  const { upcoming, past } = useMemo(() => splitBookings(items, new Date()), [items]);
  const shown = tab === 'upcoming' ? upcoming : past;

  return (
    <FlatList
      data={shown}
      keyExtractor={(b) => b.id}
      className="flex-1 bg-canvas"
      contentContainerClassName="gap-4 px-5"
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }}
      ListHeaderComponent={
        <View className="gap-4 pb-1">
          <Text variant="title" accessibilityRole="header">
            Bookings
          </Text>
          <SegmentedControl
            accessibilityLabel="Which bookings"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'upcoming', label: 'Upcoming' },
              { value: 'past', label: 'Past' },
            ]}
          />
        </View>
      }
      renderItem={({ item }) => <BookingRow booking={item} onPress={() => router.push({ pathname: '/player/bookings/[id]', params: { id: item.id } })} />}
      ListEmptyComponent={
        bookings.isPending ? (
          <LoadingView label="Loading your bookings" />
        ) : bookings.isError ? (
          <ErrorView error={bookings.error} onRetry={() => void bookings.refetch()} />
        ) : tab === 'upcoming' ? (
          <EmptyView icon="calendar" title="Nothing coming up" message="Book a court and it shows up here." actionLabel="Find a court" onAction={() => router.push('/player')} />
        ) : (
          <EmptyView icon="clock" title="No past bookings" message="Finished and cancelled bookings show up here." />
        )
      }
      ListFooterComponent={bookings.isFetchingNextPage ? <ActivityIndicator color={colors.fg} /> : undefined}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (bookings.hasNextPage && !bookings.isFetchingNextPage) void bookings.fetchNextPage();
      }}
      refreshControl={<RefreshControl refreshing={bookings.isRefetching && !bookings.isFetchingNextPage} onRefresh={() => void bookings.refetch()} tintColor={colors.fg} />}
    />
  );
}

function BookingRow({ booking, onPress }: { booking: BookingItem; onPress: () => void }) {
  const badge = statusBadge(booking.status);
  const sport = booking.sport ? sportLabel(booking.sport) : null;
  const when = `${formatDate(booking.startTime)}, ${formatTimeRange(booking.startTime, booking.endTime)}`;
  return (
    <Card onPress={onPress} accessibilityLabel={`${booking.courtName}, ${when}, ${badge.label}`}>
      <View className="flex-row items-start justify-between gap-3">
        <Text variant="heading" className="flex-1">
          {booking.courtName}
        </Text>
        <Badge label={badge.label} tone={badge.tone} />
      </View>
      <Text tone="muted">{when}</Text>
      <Text variant="caption" tone="muted">
        {[sport, formatRupees(booking.amountPaise)].filter(Boolean).join(' · ')}
      </Text>
    </Card>
  );
}
