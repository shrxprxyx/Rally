import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { CourtGallery } from '../../../src/components/CourtGallery';
import { BookingSheet } from '../../../src/components/BookingSheet';
import { DirectionsButton } from '../../../src/components/DirectionsButton';
import { SlotGrid } from '../../../src/components/SlotGrid';
import type { Sport } from '@rally/shared';
import { Badge, Button, Card, ChipRow, EmptyView, ErrorView, Icon, LoadingView, Notice, Screen, Text } from '../../../src/components/ui';
import { useBook } from '../../../src/hooks/useBook';
import { useCourt } from '../../../src/hooks/useCourt';
import { useSlots } from '../../../src/hooks/useSlots';
import { nextDays } from '../../../src/lib/days';
import { priceRange, sportLabel, weekRows } from '../../../src/lib/courts';
import { RULES } from '@rally/shared';
import { type SlotView, slotViews } from '../../../src/lib/slots';

// DIS-3: everything a player wants to know about a court before choosing a time: photos, where it is, what it costs and when it
// is open, then the day's slots to choose from. Booking a slot comes in part 9e.
export default function CourtDetailsRoute() {
  // `date` is set when the player filtered the list by a day, so the court opens on the day they were looking at.
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const focused = useIsFocused();
  // A screen that is not a tab stays alive behind the one in front, with all its state. The content is therefore drawn only
  // while the screen is in front, so each visit starts fresh: at the top, on today, with the court's first sport. The court
  // itself stays in the query cache, so it appears at once.
  return focused ? <CourtDetails id={id} requestedDate={date} /> : null;
}

function CourtDetails({ id, requestedDate }: { id: string; requestedDate?: string }) {
  const router = useRouter();
  const court = useCourt(id);
  const days = useMemo(() => nextDays(), []);
  const [date, setDate] = useState(days.find((d) => d.date === requestedDate)?.date ?? days[0]!.date);
  const [pickedSport, setPickedSport] = useState<Sport>();
  const sport = pickedSport ?? court.data?.sports[0];
  const slots = useSlots(id, date);
  const book = useBook();
  const [chosen, setChosen] = useState<SlotView>();

  function choose(slot: SlotView) {
    book.reset();
    setChosen(slot);
  }
  function closeSheet() {
    setChosen(undefined);
    book.reset();
  }

  // Opened from a link there may be nothing behind this screen, so back falls through to the court list.
  const back = () => (router.canGoBack() ? router.back() : router.replace('/player'));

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

          {court.data.requiresApproval ? <Notice tone="info" message={`The owner approves each booking. You pay now, and you get it all back if they decline or do not answer within ${RULES.booking.approvalExpiryMinutes} minutes.`} /> : null}

          <DirectionsButton lat={court.data.facility.location.lat} lng={court.data.facility.location.lng} />

          <View className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text variant="heading">Choose a time</Text>
              <Button title="Refresh" variant="ghost" icon="refresh-cw" onPress={() => void slots.refetch()} loading={slots.isRefetching} />
            </View>
            <ChipRow accessibilityLabel="Day" options={days.map((d) => ({ value: d.date, label: d.label }))} value={date} onChange={setDate} />
            {court.data.sports.length > 1 && sport ? (
              <ChipRow<Sport> accessibilityLabel="Sport" options={court.data.sports.map((s) => ({ value: s, label: sportLabel(s) }))} value={sport} onChange={setPickedSport} />
            ) : null}
            {slots.isPending ? <LoadingView label="Loading times" /> : null}
            {slots.isError ? <ErrorView error={slots.error} onRetry={() => void slots.refetch()} /> : null}
            {slots.data && sport ? (
              slots.data.slots.length === 0 ? (
                <EmptyView icon="clock" title="No times left" message="The court is closed or fully past for this day. Try another day." />
              ) : (
                <SlotGrid slots={slotViews(slots.data.slots, sport)} onSelect={choose} />
              )
            ) : null}
          </View>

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

      {court.data && sport && chosen ? (
        <BookingSheet
          court={{ id: court.data.id, name: court.data.name }}
          sport={sport}
          slot={chosen}
          book={book}
          onClose={closeSheet}
          onAddMoney={() => {
            closeSheet();
            router.push('/player/wallet');
          }}
          onViewBookings={() => {
            const bookingId = book.data?.id;
            closeSheet();
            router.push(bookingId ? { pathname: '/player/bookings/[id]', params: { id: bookingId } } : '/player/bookings');
          }}
        />
      ) : null}
    </Screen>
  );
}
