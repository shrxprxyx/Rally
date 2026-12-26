import type { Sport } from '@rally/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { CourtPhotos } from '../../../src/components/CourtPhotos';
import { MaintenanceBlocks } from '../../../src/components/MaintenanceBlocks';
import { HoursEditor } from '../../../src/components/HoursEditor';
import { PriceEditor } from '../../../src/components/PriceEditor';
import { SportChips } from '../../../src/components/SportChips';
import { Badge, Button, Card, ErrorView, Input, LoadingView, Notice, Screen, SegmentedControl, Text, errorMessage } from '../../../src/components/ui';
import { useOwnerCourts, useSetHours, useSetPrices, useUpdateCourt } from '../../../src/hooks/useFacilities';
import { type PriceLine, coverageGaps, hoursBody, linesFrom, pricesBody, pricesError, sameWeek, weekError, weekFrom } from '../../../src/lib/courtEdit';
import { type OwnerCourt, courtNeeds } from '../../../src/lib/facilities';

export default function ManageCourtRoute() {
  const { id, facilityId } = useLocalSearchParams<{ id: string; facilityId: string }>();
  const courts = useOwnerCourts(facilityId);
  const { refetch } = courts;
  useFocusEffect(useCallback(() => void refetch(), [refetch]));
  if (courts.isPending) return <Screen top><LoadingView label="Loading the court" /></Screen>;
  if (courts.isError) return <Screen top><ErrorView error={courts.error} onRetry={() => void courts.refetch()} /></Screen>;
  const court = courts.data.find((c) => c.id === id);
  if (!court) return <Screen top><ErrorView error={new Error('That court was not found.')} /></Screen>;
  // Keyed by court, so what the owner has typed starts again from what is saved when they open another court.
  return <ManageCourt key={court.id} court={court} />;
}

// OWN-4 to OWN-8: everything that makes a court bookable. Name and sports, how bookings are accepted, the week's opening hours
// and the prices. Each part saves on its own, so a mistake in one never blocks another.
function ManageCourt({ court }: { court: OwnerCourt }) {
  const router = useRouter();
  const needs = courtNeeds(court);
  return (
    <Screen top>
      <Button title="Back to facility" variant="ghost" icon="arrow-left" onPress={() => router.replace({ pathname: '/owner/facilities/[id]', params: { id: court.facilityId } })} />
      <View className="gap-2">
        <Text variant="title" accessibilityRole="header">
          {court.name}
        </Text>
        <View className="flex-row">{needs ? <Badge label={needs} tone="warning" /> : <Badge label="Ready to book" tone="success" />}</View>
      </View>
      <DetailsSection court={court} />
      <CourtPhotos court={court} />
      <ApprovalSection court={court} />
      <HoursAndPrices court={court} />
      <MaintenanceBlocks courtId={court.id} />
    </Screen>
  );
}

function DetailsSection({ court }: { court: OwnerCourt }) {
  const update = useUpdateCourt(court.facilityId, court.id);
  const [name, setName] = useState(court.name);
  const [sports, setSports] = useState<Sport[]>(court.sports);
  const [shown, setShown] = useState(false);
  const nameError = name.trim() ? undefined : 'Enter the court name';
  const sportsError = sports.length > 0 ? undefined : 'Pick at least one sport';
  const dirty = name.trim() !== court.name || sports.length !== court.sports.length || sports.some((s) => !court.sports.includes(s));
  return (
    <Card>
      <Text variant="heading">Details</Text>
      <Input label="Court name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={80} error={shown ? nameError : undefined} />
      <Text variant="label">Sports</Text>
      <SportChips selected={sports} onToggle={(sport) => setSports((list) => (list.includes(sport) ? list.filter((s) => s !== sport) : [...list, sport]))} />
      {shown && sportsError ? <Text variant="caption" tone="danger">{sportsError}</Text> : null}
      {update.isError ? <Notice message={errorMessage(update.error)} /> : null}
      {update.isSuccess && !dirty ? <Notice tone="info" message="Saved." /> : null}
      <Button
        title="Save details"
        disabled={!dirty}
        loading={update.isPending}
        onPress={() => {
          setShown(true);
          if (nameError || sportsError) return;
          update.mutate({ name: name.trim(), sports });
        }}
      />
    </Card>
  );
}

// OWN-8. Switching it never changes bookings that exist: requests already waiting keep waiting.
function ApprovalSection({ court }: { court: OwnerCourt }) {
  const update = useUpdateCourt(court.facilityId, court.id);
  const value = court.requiresApproval ? 'approve' : 'instant';
  return (
    <Card>
      <Text variant="heading">Accepting bookings</Text>
      <SegmentedControl
        accessibilityLabel="How bookings are accepted"
        value={update.isPending ? (update.variables?.requiresApproval ? 'approve' : 'instant') : value}
        onChange={(next) => update.mutate({ requiresApproval: next === 'approve' })}
        options={[
          { value: 'instant', label: 'Instant' },
          { value: 'approve', label: 'I approve each' },
        ]}
      />
      <Text tone="muted">
        {court.requiresApproval
          ? 'Players pay when they book and you have 30 minutes to accept. If you decline or do not answer, they get everything back.'
          : 'A player who pays gets the slot at once.'}{' '}
        Changing this does not affect bookings that already exist.
      </Text>
      {update.isError ? <Notice message={errorMessage(update.error)} /> : null}
    </Card>
  );
}

function HoursAndPrices({ court }: { court: OwnerCourt }) {
  const savedWeek = useMemo(() => weekFrom(court.hours), [court.hours]);
  const savedLines = useMemo(() => linesFrom(court.prices, court.sports), [court.prices, court.sports]);
  const [week, setWeek] = useState(savedWeek);
  const [lines, setLines] = useState<PriceLine[]>(savedLines);
  const setHours = useSetHours(court.facilityId, court.id);
  const setPrices = useSetPrices(court.facilityId, court.id);

  const hoursProblem = weekError(week);
  const hoursDirty = !sameWeek(week, savedWeek);
  const priceProblem = pricesError(lines);
  const pricesDirty = JSON.stringify(lines) !== JSON.stringify(savedLines);
  // Judged on what is on screen, so the owner sees a gap before saving, not after.
  const gaps = coverageGaps(week, lines, court.sports);

  return (
    <>
      <Card>
        <Text variant="heading">Opening hours</Text>
        <Text tone="muted">Players can book slots between opening and closing. A closed day has no slots.</Text>
        <HoursEditor week={week} onChange={setWeek} />
        {hoursProblem ? <Notice message={hoursProblem} /> : null}
        {setHours.isError ? <Notice message={errorMessage(setHours.error)} /> : null}
        {setHours.isSuccess && !hoursDirty ? <Notice tone="info" message="Saved." /> : null}
        <Button title="Save hours" disabled={!hoursDirty || Boolean(hoursProblem)} loading={setHours.isPending} onPress={() => setHours.mutate(hoursBody(week))} />
      </Card>

      <Card>
        <Text variant="heading">Prices</Text>
        <Text tone="muted">A slot is priced by the time it starts. A slot with no price cannot be booked.</Text>
        <PriceEditor sports={court.sports} lines={lines} onChange={setLines} />
        {gaps.map((gap) => (
          <Notice key={gap} tone="info" message={gap} />
        ))}
        {priceProblem ? <Notice message={priceProblem} /> : null}
        {setPrices.isError ? <Notice message={errorMessage(setPrices.error)} /> : null}
        {setPrices.isSuccess && !pricesDirty ? <Notice tone="info" message="Saved." /> : null}
        <Button title="Save prices" disabled={!pricesDirty || Boolean(priceProblem)} loading={setPrices.isPending} onPress={() => setPrices.mutate(pricesBody(lines))} />
      </Card>
    </>
  );
}
