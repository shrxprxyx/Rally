import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Card, ChipRow, ErrorView, Icon, LoadingView, StatCard, Text } from '../../src/components/ui';
import { useAnalytics } from '../../src/hooks/useDashboard';
import { useOwnerBookings, useOwnerCourtOptions } from '../../src/hooks/useOwnerBookings';
import { DEFAULT_RANGE, RANGES, type RangeKey, occupancyDetail, occupancyText, revenueText } from '../../src/lib/dashboard';
import { NO_FILTERS } from '../../src/lib/ownerBookings';
import { useAuth } from '../../src/providers/AuthProvider';
import { useTheme } from '../../src/theme/ThemeProvider';

// OWN-9: how the courts are doing. Revenue is what players paid minus what they got back, and occupancy is the booked share of the
// hours the courts were open. The owner has no profile tab, so signing out lives here.
export default function Dashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { profile, signOut } = useAuth();
  const [range, setRange] = useState<RangeKey>(DEFAULT_RANGE);
  const [courtId, setCourtId] = useState<'all' | string>('all');
  const stats = useAnalytics(range, courtId);
  const courtOptions = useOwnerCourtOptions();
  const courtChoices = useMemo(() => [{ value: 'all', label: 'All courts' }, ...courtOptions], [courtOptions]);

  // Requests waiting for an answer are the one thing that cannot wait, so they are shown first.
  const waiting = useOwnerBookings({ ...NO_FILTERS, status: 'pending' });
  const waitingCount = waiting.data?.pages[0]?.items.length ?? 0;
  const waitingText = `${waitingCount}${waiting.data?.pages[0] && waiting.hasNextPage ? '+' : ''}`;

  // The tab stays mounted behind the others, so each visit asks again.
  const { refetch } = stats;
  const refetchWaiting = waiting.refetch;
  useFocusEffect(
    useCallback(() => {
      void refetch();
      void refetchWaiting();
    }, [refetch, refetchWaiting]),
  );

  const data = stats.data;
  return (
    <ScrollView
      className="flex-1 bg-canvas"
      contentContainerClassName="gap-4 px-5"
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }}
      refreshControl={<RefreshControl refreshing={stats.isRefetching} onRefresh={() => { void refetch(); void refetchWaiting(); }} tintColor={colors.fg} />}
    >
      <View className="flex-row items-center justify-between">
        <Text variant="title" accessibilityRole="header">
          Dashboard
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Your account"
          onPress={() =>
            Alert.alert(profile?.name ?? 'Your account', undefined, [
              { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
              { text: 'Cancel', style: 'cancel' },
            ])
          }
        >
          <Avatar name={profile?.name ?? ''} />
        </Pressable>
      </View>

      {waitingCount > 0 ? (
        <Card onPress={() => router.push('/owner/bookings')} accessibilityLabel={`${waitingText} requests waiting for you. Open bookings.`}>
          <View className="flex-row items-center gap-3">
            <Icon name="clock" size={20} tone="warningSoftFg" />
            <Text variant="heading" className="flex-1">
              {waitingText} {waitingCount === 1 && !waiting.hasNextPage ? 'request is' : 'requests are'} waiting for you
            </Text>
            <Icon name="chevron-right" size={20} tone="fgMuted" />
          </View>
          <Text tone="muted">Players have already paid. Answer within 30 minutes, or they get everything back.</Text>
        </Card>
      ) : null}

      <ChipRow accessibilityLabel="Range" options={RANGES} value={range} onChange={setRange} />
      {courtOptions.length > 1 ? <ChipRow accessibilityLabel="Court" options={courtChoices} value={courtId} onChange={setCourtId} /> : null}

      {stats.isPending ? (
        <LoadingView label="Loading your numbers" />
      ) : stats.isError ? (
        <ErrorView error={stats.error} onRetry={() => void stats.refetch()} />
      ) : data ? (
        <>
          <StatCard label="Revenue" value={revenueText(data.revenuePaise)} />
          <View className="flex-row gap-3">
            <View className="flex-1">
              <StatCard label="Bookings" value={data.bookedCount} />
            </View>
            <View className="flex-1">
              <StatCard label="Occupancy" value={occupancyText(data.occupancy)} />
            </View>
          </View>
          <Text tone="muted" variant="caption">
            {occupancyDetail(data)}
          </Text>
          {data.courts === 0 ? (
            <Card>
              <Text tone="muted">You have no courts yet. Add a facility and a court under Facilities, and the numbers start here.</Text>
            </Card>
          ) : data.bookedCount === 0 ? (
            <Card>
              <Text tone="muted">No confirmed bookings in this range yet.</Text>
            </Card>
          ) : null}
          <Card>
            <Text variant="label">How this is counted</Text>
            <Text tone="muted" variant="caption">
              A booking belongs to the day it starts. Revenue is what players paid minus what they got back, and does not include requests still waiting for your answer. Occupancy is confirmed and finished booked hours out of the hours your courts were open, minus any time you blocked. All amounts are simulated.
            </Text>
          </Card>
        </>
      ) : null}

      <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
    </ScrollView>
  );
}
