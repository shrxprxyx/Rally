import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { CourtGallery } from '../../../src/components/CourtGallery';
import { DirectionsButton } from '../../../src/components/DirectionsButton';
import { Badge, Card, ErrorView, Icon, LoadingView, Notice, Screen, Text } from '../../../src/components/ui';
import { useCourt } from '../../../src/hooks/useCourt';
import { priceRange, sportLabel, weekRows } from '../../../src/lib/courts';

// DIS-3: everything a player wants to know about a court before choosing a time: photos, where it is, what it costs and when it
// is open. Choosing a day and a slot comes in part 9c.
export default function CourtDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const court = useCourt(id);
  const focused = useIsFocused();

  // Opened from a link there may be nothing behind this screen, so back falls through to the court list.
  const back = () => (router.canGoBack() ? router.back() : router.replace('/player'));

  // A screen that is not a tab stays alive behind the one in front. Drawing nothing while it is out of sight means the next court
  // opens at the top, not wherever the last one was scrolled to. The court itself stays in the query cache, so it appears at once.
  if (!focused) return null;

  return (
    <Screen top>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to courts" onPress={back} hitSlop={12} className="min-h-11 flex-row items-center gap-2 self-start active:opacity-60">
        <Icon name="arrow-left" size={20} />
        <Text variant="label">Courts</Text>
      </Pressable>

      {court.isPending ? <LoadingView label="Loading court" /> : null}
      {court.isError ? <ErrorView error={court.error} onRetry={() => void court.refetch()} /> : null}
      {court.data ? (
        <>
          <CourtGallery images={court.data.images} />

          <View className="gap-2">
            <Text variant="title" accessibilityRole="header">
              {court.data.name}
            </Text>
            <Text tone="muted">{court.data.facility.name}</Text>
            <Text tone="muted" variant="caption">
              {court.data.facility.address}
            </Text>
            <View className="flex-row flex-wrap gap-2 pt-1">
              {court.data.sports.map((sport) => (
                <Badge key={sport} label={sportLabel(sport)} />
              ))}
            </View>
          </View>

          {court.data.requiresApproval ? <Notice tone="info" message="The owner approves each booking. You pay when they accept, and you are refunded if they decline." /> : null}

          <DirectionsButton lat={court.data.facility.location.lat} lng={court.data.facility.location.lng} />

          {court.data.description ? (
            <View className="gap-2">
              <Text variant="heading">About</Text>
              <Text tone="muted">{court.data.description}</Text>
            </View>
          ) : null}

          <View className="gap-3">
            <Text variant="heading">Price</Text>
            <Card>
              {court.data.priceSummary.length === 0 ? (
                <Text tone="muted">No prices are set yet.</Text>
              ) : (
                court.data.priceSummary.map((row) => (
                  <View key={row.sport} className="flex-row items-center justify-between gap-3 py-1">
                    <Text>{sportLabel(row.sport)}</Text>
                    <Text variant="label">{priceRange(row.fromPaise, row.toPaise)} per slot</Text>
                  </View>
                ))
              )}
            </Card>
          </View>

          <View className="gap-3">
            <Text variant="heading">Opening hours</Text>
            <Card>
              {weekRows(court.data.hours).map((row) => (
                <View key={row.day} className="flex-row items-center justify-between gap-3 py-1">
                  <Text tone="muted">{row.day}</Text>
                  <Text variant="label" tone={row.text === 'Closed' ? 'muted' : 'default'}>
                    {row.text}
                  </Text>
                </View>
              ))}
            </Card>
          </View>
        </>
      ) : null}
    </Screen>
  );
}
