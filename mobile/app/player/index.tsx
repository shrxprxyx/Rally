import { useRouter } from 'expo-router';
import { type ReactElement, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CourtCard } from '../../src/components/CourtCard';
import { PlaceForm } from '../../src/components/PlaceForm';
import { Button, ChipRow, EmptyView, ErrorView, Icon, LoadingView, Text } from '../../src/components/ui';
import { useCourts } from '../../src/hooks/useCourts';
import { useLocation } from '../../src/hooks/useLocation';
import { type CourtFilters, NO_FILTERS, PRICE_BANDS, PRICE_BAND_KEYS, SPORT_OPTIONS, type PriceBand, isFiltered, sportLabel } from '../../src/lib/courts';
import { HOUR_OPTIONS, nextDays } from '../../src/lib/days';
import { useTheme } from '../../src/theme/ThemeProvider';

const SPORT_CHOICES = [{ value: 'all' as const, label: 'All sports' }, ...SPORT_OPTIONS.map((sport) => ({ value: sport, label: sportLabel(sport) }))];
const TIME_CHOICES = HOUR_OPTIONS;
const PRICE_CHOICES = PRICE_BAND_KEYS.map((key) => ({ value: key, label: PRICE_BANDS[key].label }));

// DIS-1 and DIS-2: the courts near the player, nearest first, with a sport and a price filter.
export default function Courts() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { state, locate, setCity, setPlace } = useLocation();
  const [filters, setFilters] = useState<CourtFilters>(NO_FILTERS);
  const coords = state.status === 'ready' ? state.coords : null;
  const courts = useCourts(coords, filters);
  const items = useMemo(() => courts.data?.pages.flatMap((page) => page.items) ?? [], [courts.data]);
  const filtered = isFiltered(filters);
  const dayChoices = useMemo(() => [{ value: 'any', label: 'Any day' }, ...nextDays().map((d) => ({ value: d.date, label: d.label }))], []);

  const header = (
    <View className="gap-4 pb-2">
      <Text variant="title" accessibilityRole="header">
        Courts
      </Text>
      {state.status === 'ready' ? (
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1 flex-row items-center gap-2">
            <Icon name="navigation" size={14} tone="fgMuted" />
            <Text tone="muted" numberOfLines={1} className="flex-1">
              {state.source === 'device' ? 'Near you' : `Near ${state.label}`}
            </Text>
          </View>
          {state.source === 'place' ? <Button title="Use my location" variant="ghost" onPress={() => void locate()} /> : null}
        </View>
      ) : null}
      {state.status === 'ready' ? (
        <View className="gap-3">
          <ChipRow accessibilityLabel="Sport" options={SPORT_CHOICES} value={filters.sport} onChange={(sport) => setFilters((f) => ({ ...f, sport }))} />
          <ChipRow<PriceBand> accessibilityLabel="Price" options={PRICE_CHOICES} value={filters.price} onChange={(price) => setFilters((f) => ({ ...f, price }))} />
          <ChipRow accessibilityLabel="Day" options={dayChoices} value={filters.date} onChange={(date) => setFilters((f) => ({ ...f, date }))} />
          {filters.date !== 'any' ? <ChipRow accessibilityLabel="Start time" options={TIME_CHOICES} value={filters.time} onChange={(time) => setFilters((f) => ({ ...f, time }))} /> : null}
        </View>
      ) : null}
    </View>
  );

  // Everything before the list: finding the place, asking for one, or the first page loading or failing.
  let body: ReactElement | null = null;
  if (state.status === 'locating') body = <LoadingView label="Finding your location" />;
  else if (state.status === 'needsPlace') body = <PlaceForm reason={state.reason} onPickCity={setCity} onSubmit={setPlace} onRetryDevice={() => void locate()} />;
  else if (courts.isPending) body = <LoadingView label="Finding courts" />;
  else if (courts.isError && items.length === 0) body = <ErrorView error={courts.error} onRetry={() => void courts.refetch()} />;

  return (
    <FlatList
      className="flex-1 bg-canvas"
      contentContainerClassName="gap-4 px-5"
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: 32 }}
      data={body ? [] : items}
      keyExtractor={(court) => court.id}
      renderItem={({ item }) => <CourtCard court={item} onPress={() => router.push({ pathname: '/player/courts/[id]', params: filters.date === 'any' ? { id: item.id } : { id: item.id, date: filters.date } })} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        body ?? (
          <EmptyView
            icon="map-pin"
            title="No courts found"
            message={filtered ? 'Try another sport or price.' : 'There are no courts near here yet.'}
            actionLabel={filtered ? 'Clear filters' : undefined}
            onAction={filtered ? () => setFilters(NO_FILTERS) : undefined}
          />
        )
      }
      ListFooterComponent={
        courts.isFetchingNextPage ? (
          <View className="py-4">
            <ActivityIndicator color={colors.fg} />
          </View>
        ) : courts.isFetchNextPageError ? (
          <ErrorView error={courts.error} onRetry={() => void courts.fetchNextPage()} />
        ) : undefined
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (courts.hasNextPage && !courts.isFetchingNextPage && !courts.isFetchNextPageError) void courts.fetchNextPage();
      }}
      refreshControl={
        coords ? <RefreshControl refreshing={courts.isRefetching && !courts.isFetchingNextPage} onRefresh={() => void courts.refetch()} tintColor={colors.fg} /> : undefined
      }
      keyboardShouldPersistTaps="handled"
    />
  );
}
