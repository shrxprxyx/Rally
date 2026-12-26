import type { CreateFacilityInput } from '@rally/shared';
import * as Location from 'expo-location';
import { useState } from 'react';
import { View } from 'react-native';
import { type DraftErrors, EMPTY_DRAFT, type FacilityDraft, checkDraft, coordinateText } from '../lib/facilities';
import { Button, Card, Input, Notice, Text } from './ui';

type Props = {
  initial?: FacilityDraft;
  submitLabel: string;
  busy: boolean;
  // What went wrong when the owner last tried to save, in words.
  error?: string;
  onSubmit: (input: CreateFacilityInput) => void;
};

// The form for a facility, used to register one and to edit one (OWN-1, OWN-2). The location comes from the phone when the owner
// is at the facility, or from coordinates typed in (copied from a map). Nothing is sent until every field passes the API's own limits.
export function FacilityForm({ initial = EMPTY_DRAFT, submitLabel, busy, error, onSubmit }: Props) {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string>();
  const set = (field: keyof FacilityDraft) => (text: string) => {
    setDraft((d) => ({ ...d, [field]: text }));
    setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
  };

  async function useHere() {
    setLocating(true);
    setLocationNote(undefined);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return setLocationNote('Location is off for Rally. Type the coordinates instead, or allow location in Settings.');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setDraft((d) => ({ ...d, lat: coordinateText(coords.latitude), lng: coordinateText(coords.longitude) }));
      setErrors((e) => ({ ...e, lat: undefined, lng: undefined }));
    } catch {
      setLocationNote('We could not read your location. Type the coordinates instead.');
    } finally {
      setLocating(false);
    }
  }

  function submit() {
    const result = checkDraft(draft);
    if (!result.ok) return setErrors(result.errors);
    setErrors({});
    onSubmit(result.input);
  }

  return (
    <View className="gap-4">
      <Card>
        <Input label="Facility name" value={draft.name} onChangeText={set('name')} autoCapitalize="words" maxLength={120} error={errors.name} />
        <Input label="Address" value={draft.address} onChangeText={set('address')} autoCapitalize="words" maxLength={300} error={errors.address} />
        <Input label="Description (optional)" value={draft.description} onChangeText={set('description')} multiline maxLength={2000} error={errors.description} />
      </Card>

      <Card>
        <Text variant="heading">Location</Text>
        <Text tone="muted">Players use this for distance and directions. Stand at the facility and use your phone, or type the coordinates from a map.</Text>
        <Button title="Use my current location" variant="secondary" icon="map-pin" loading={locating} onPress={() => void useHere()} />
        {locationNote ? <Notice message={locationNote} /> : null}
        <Input label="Latitude" value={draft.lat} onChangeText={set('lat')} keyboardType="numbers-and-punctuation" autoCapitalize="none" error={errors.lat} />
        <Input label="Longitude" value={draft.lng} onChangeText={set('lng')} keyboardType="numbers-and-punctuation" autoCapitalize="none" error={errors.lng} />
      </Card>

      {error ? <Notice message={error} /> : null}
      <Button title={submitLabel} loading={busy} onPress={submit} />
    </View>
  );
}
