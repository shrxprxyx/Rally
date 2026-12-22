import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import type { NoLocationReason } from '../hooks/useLocation';
import { CITIES, type City } from '../lib/places';
import { Button, Card, Input, Text } from './ui';

const WHY: Record<NoLocationReason, string> = {
  denied: 'Location is off for Rally, so we cannot see what is near you.',
  blocked: 'Location is blocked for Rally, so we cannot see what is near you. You can allow it in Settings.',
  unavailable: 'We could not read your location. Is location switched on for your phone?',
};

// Shown when the phone's location is not available. The player names a city or an area instead, so the courts can still be
// ordered by distance. A city can be picked from a list, which always works, or an area typed, which is a best effort:
// `onSubmit` returns a message when the place cannot be found.
export function PlaceForm({
  reason,
  onPickCity,
  onSubmit,
  onRetryDevice,
}: {
  reason: NoLocationReason;
  onPickCity: (city: City) => void;
  onSubmit: (text: string) => Promise<string | null>;
  onRetryDevice: () => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError((await onSubmit(text)) ?? undefined);
    setBusy(false);
  }

  return (
    <Card>
      <Text variant="heading">Where are you playing?</Text>
      <Text tone="muted">
        {WHY[reason]} Pick your city and we will show courts near it.
      </Text>
      <View className="flex-row flex-wrap gap-2 pt-1">
        {CITIES.map((city) => (
          <Pressable
            key={city.name}
            accessibilityRole="button"
            accessibilityLabel={city.name}
            onPress={() => onPickCity(city)}
            className="min-h-11 justify-center rounded-full border border-line bg-field px-4 active:opacity-60"
          >
            <Text variant="label">{city.name}</Text>
          </Pressable>
        ))}
      </View>
      <View className="gap-3 pt-3">
        <Input label="Or search for an area" icon="map-pin" value={text} onChangeText={setText} error={error} placeholder="Indiranagar, Bengaluru" returnKeyType="search" onSubmitEditing={() => void submit()} editable={!busy} />
        <Button title="Search" variant="secondary" onPress={() => void submit()} loading={busy} />
        {reason === 'blocked' ? (
          <Button title="Turn on location in Settings" variant="ghost" onPress={() => void Linking.openSettings()} />
        ) : (
          <Button title="Use my location instead" variant="ghost" onPress={onRetryDevice} disabled={busy} />
        )}
      </View>
    </Card>
  );
}
