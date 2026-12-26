import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Button, Card, EmptyView, ErrorView, LoadingView, Text } from '../../src/components/ui';
import { useFacilities } from '../../src/hooks/useFacilities';
import { type FacilityItem, verificationBadge } from '../../src/lib/facilities';
import { useTheme } from '../../src/theme/ThemeProvider';

// OWN-1: the owner's facilities with their review status. A facility is invisible to players until it is verified.
export default function Facilities() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const facilities = useFacilities();

  // The status can change in the Supabase dashboard while the app is open, so each visit asks again.
  const { refetch } = facilities;
  useFocusEffect(useCallback(() => void refetch(), [refetch]));
  const items = useMemo(() => facilities.data?.pages.flatMap((p) => p.items) ?? [], [facilities.data]);
  const add = () => router.push('/owner/facilities/create');

  return (
    <FlatList
      data={items}
      keyExtractor={(f) => f.id}
      className="flex-1 bg-canvas"
      contentContainerClassName="gap-4 px-5"
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }}
      ListHeaderComponent={
        <View className="gap-4 pb-1">
          <Text variant="title" accessibilityRole="header">
            Facilities
          </Text>
          {items.length > 0 ? <Button title="Add a facility" icon="plus" onPress={add} /> : null}
        </View>
      }
      renderItem={({ item }) => <FacilityRow facility={item} onPress={() => router.push({ pathname: '/owner/facilities/[id]', params: { id: item.id } })} />}
      ListEmptyComponent={
        facilities.isPending ? (
          <LoadingView label="Loading your facilities" />
        ) : facilities.isError ? (
          <ErrorView error={facilities.error} onRetry={() => void facilities.refetch()} />
        ) : (
          <EmptyView icon="home" title="No facilities yet" message="Add your venue, then its courts, hours and prices. Players can book once Rally has verified it." actionLabel="Add a facility" onAction={add} />
        )
      }
      ListFooterComponent={facilities.isFetchingNextPage ? <ActivityIndicator color={colors.fg} /> : undefined}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (facilities.hasNextPage && !facilities.isFetchingNextPage) void facilities.fetchNextPage();
      }}
      refreshControl={<RefreshControl refreshing={facilities.isRefetching && !facilities.isFetchingNextPage} onRefresh={() => void facilities.refetch()} tintColor={colors.fg} />}
    />
  );
}

function FacilityRow({ facility, onPress }: { facility: FacilityItem; onPress: () => void }) {
  const badge = verificationBadge(facility.verificationStatus);
  return (
    <Card onPress={onPress} accessibilityLabel={`${facility.name}, ${badge.label}`}>
      <View className="flex-row items-start justify-between gap-3">
        <Text variant="heading" className="flex-1">
          {facility.name}
        </Text>
        <Badge label={badge.label} tone={badge.tone} />
      </View>
      <Text tone="muted">{facility.address}</Text>
      {facility.verificationStatus === 'rejected' && facility.rejectionReason ? (
        <Text variant="caption" tone="danger">
          {facility.rejectionReason}
        </Text>
      ) : null}
    </Card>
  );
}
