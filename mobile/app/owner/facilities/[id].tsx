import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import type { Sport } from '@rally/shared';
import { FacilityForm } from '../../../src/components/FacilityForm';
import { SportChips } from '../../../src/components/SportChips';
import { Badge, Button, Card, EmptyView, ErrorView, Input, LoadingView, Notice, Screen, Text, errorMessage } from '../../../src/components/ui';
import { useCreateCourt, useFacility, useOwnerCourts, useUpdateFacility } from '../../../src/hooks/useFacilities';
import { sportLabel } from '../../../src/lib/courts';
import { type FacilityItem, type OwnerCourt, changesFrom, courtNeeds, draftFrom, verificationBadge, verificationNote } from '../../../src/lib/facilities';

export default function FacilityRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const facility = useFacility(id);
  // A screen opened from a list stays mounted behind the tabs, so coming back to it does not load it again by itself. The status
  // changes in the Supabase dashboard while the app is open, so each visit asks again.
  const { refetch } = facility;
  useFocusEffect(useCallback(() => void refetch(), [refetch]));
  if (facility.isPending) return <Screen top><LoadingView label="Loading your facility" /></Screen>;
  if (facility.isError) return <Screen top><ErrorView error={facility.error} onRetry={() => void facility.refetch()} /></Screen>;
  return <FacilityDetails facility={facility.data} />;
}

// OWN-2: a facility's status, its details (editable) and its courts. Saving a rejected facility sends it back for review.
function FacilityDetails({ facility }: { facility: FacilityItem }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const update = useUpdateFacility(facility.id);
  const courts = useOwnerCourts(facility.id);
  const refetchCourts = courts.refetch;
  useFocusEffect(useCallback(() => void refetchCourts(), [refetchCourts]));
  const badge = verificationBadge(facility.verificationStatus);
  const rejected = facility.verificationStatus === 'rejected';

  return (
    <Screen top>
      <Button title="Back to facilities" variant="ghost" icon="arrow-left" onPress={() => router.replace('/owner/facilities')} />
      <View className="gap-2">
        <Text variant="title" accessibilityRole="header">
          {facility.name}
        </Text>
        <View className="flex-row">
          <Badge label={badge.label} tone={badge.tone} />
        </View>
      </View>
      <Notice tone={rejected ? 'danger' : 'info'} message={verificationNote(facility)} />

      {editing ? (
        <FacilityForm
          initial={draftFrom(facility)}
          submitLabel={rejected ? 'Save and send for review' : 'Save changes'}
          busy={update.isPending}
          error={update.isError ? errorMessage(update.error) : undefined}
          onSubmit={(input) => {
            const changes = changesFrom(facility, input);
            if (Object.keys(changes).length === 0) return setEditing(false);
            update.mutate(changes, { onSuccess: () => setEditing(false) });
          }}
        />
      ) : (
        <Card>
          <Text tone="muted">{facility.address}</Text>
          {facility.description ? <Text>{facility.description}</Text> : null}
          <Text variant="caption" tone="muted">
            {facility.location.lat}, {facility.location.lng}
          </Text>
          <Button title={rejected ? 'Fix and resubmit' : 'Edit details'} variant="secondary" icon="edit-2" onPress={() => setEditing(true)} />
        </Card>
      )}
      {editing ? <Button title="Cancel" variant="ghost" onPress={() => { update.reset(); setEditing(false); }} /> : null}

      <Text variant="heading">Courts</Text>
      {courts.isPending ? (
        <LoadingView label="Loading courts" />
      ) : courts.isError ? (
        <ErrorView error={courts.error} onRetry={() => void courts.refetch()} />
      ) : courts.data.length === 0 ? (
        <EmptyView icon="grid" title="No courts yet" message="Add each court players can book, then set its hours and prices." />
      ) : (
        courts.data.map((court) => <CourtRow key={court.id} court={court} onPress={() => router.push({ pathname: '/owner/manage-court/[id]', params: { id: court.id, facilityId: facility.id } })} />)
      )}
      <AddCourt facilityId={facility.id} />
    </Screen>
  );
}

function CourtRow({ court, onPress }: { court: OwnerCourt; onPress: () => void }) {
  const needs = courtNeeds(court);
  return (
    <Card onPress={onPress} accessibilityLabel={`${court.name}, manage`}>
      <Text variant="heading">{court.name}</Text>
      <Text tone="muted">{court.sports.map(sportLabel).join(', ')}</Text>
      {needs ? <Badge label={needs} tone="warning" /> : <Badge label="Ready to book" tone="success" />}
    </Card>
  );
}

// A court needs a name and at least one sport. Hours and prices come next, on the court's own screen.
function AddCourt({ facilityId }: { facilityId: string }) {
  const create = useCreateCourt(facilityId);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [sports, setSports] = useState<Sport[]>([]);
  const [shown, setShown] = useState(false);
  const nameError = name.trim() ? undefined : 'Enter the court name';
  const sportsError = sports.length > 0 ? undefined : 'Pick at least one sport';

  if (!open) return <Button title="Add a court" variant="secondary" icon="plus" onPress={() => setOpen(true)} />;
  return (
    <Card>
      <Text variant="heading">New court</Text>
      <Input label="Court name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={80} error={shown ? nameError : undefined} />
      <Text variant="label">Sports</Text>
      <SportChips selected={sports} onToggle={(sport) => setSports((list) => (list.includes(sport) ? list.filter((s) => s !== sport) : [...list, sport]))} />
      {shown && sportsError ? (
        <Text variant="caption" tone="danger">
          {sportsError}
        </Text>
      ) : null}
      {create.isError ? <Notice message={errorMessage(create.error)} /> : null}
      <Button
        title="Add court"
        loading={create.isPending}
        onPress={() => {
          setShown(true);
          if (nameError || sportsError) return;
          create.mutate({ name: name.trim(), sports }, { onSuccess: () => { setOpen(false); setName(''); setSports([]); setShown(false); } });
        }}
      />
      <Button title="Cancel" variant="ghost" onPress={() => { create.reset(); setOpen(false); }} />
    </Card>
  );
}
