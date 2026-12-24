import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Button, Card, ChipRow, Input, Notice, Screen, Text, errorMessage } from '../../src/components/ui';
import { useHomePlace } from '../../src/hooks/useHomePlace';
import { sportLabel, SPORT_OPTIONS } from '../../src/lib/courts';
import { CITIES } from '../../src/lib/places';
import { PhotoError, uploadProfilePhoto } from '../../src/lib/photo';
import { SKILL_LEVELS, type SkillLevel, changesFrom, nameError, setSkill, toggleSport } from '../../src/lib/profileEdit';
import { useAuth } from '../../src/providers/AuthProvider';

// ACC-3: the player's own profile: photo, name, home location and sports. The role is shown and cannot change.
export default function Profile() {
  const { profile, signOut, updateProfile } = useAuth();
  const home = useHomePlace();
  const [name, setName] = useState(profile?.name ?? '');
  const [sports, setSports] = useState(profile?.sports ?? []);
  const [shownName, setShownName] = useState(false);
  const [busy, setBusy] = useState<'save' | 'photo' | null>(null);
  const [message, setMessage] = useState<{ tone: 'danger' | 'info'; text: string }>();

  if (!profile) return null;
  const changes = changesFrom(profile, { name, sports });
  const dirty = Object.keys(changes).length > 0;
  const problem = nameError(name);

  const fail = (error: unknown) => setMessage({ tone: 'danger', text: error instanceof PhotoError ? error.message : errorMessage(error) });

  async function save() {
    setShownName(true);
    if (problem || !dirty) return;
    setBusy('save');
    setMessage(undefined);
    try {
      await updateProfile(changes);
      setMessage({ tone: 'info', text: 'Saved.' });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function changePhoto() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    const asset = picked.canceled ? undefined : picked.assets[0];
    if (!asset) return;
    setBusy('photo');
    setMessage(undefined);
    try {
      await updateProfile({ photoPath: await uploadProfilePhoto(asset) });
      setMessage({ tone: 'info', text: 'Photo saved.' });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function saveHome(place: { name: string; lat: number; lng: number }) {
    setMessage(undefined);
    try {
      await home.save.mutateAsync(place);
      setMessage({ tone: 'info', text: `Home location set to ${place.name}.` });
    } catch (error) {
      fail(error);
    }
  }

  async function useCurrentLocation() {
    setMessage(undefined);
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return setMessage({ tone: 'danger', text: 'Allow location for Rally in Settings, or pick a city below.' });
    try {
      const { coords } = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      // About 110 m is plenty for ordering courts, and it is all the app keeps.
      await saveHome({ name: 'Current location', lat: Math.round(coords.latitude * 1000) / 1000, lng: Math.round(coords.longitude * 1000) / 1000 });
    } catch {
      setMessage({ tone: 'danger', text: 'We could not read your location. Pick a city below.' });
    }
  }

  return (
    <Screen top>
      <Text variant="title" accessibilityRole="header">
        Profile
      </Text>

      <Card>
        <View className="flex-row items-center gap-4">
          <Avatar name={profile.name} uri={profile.photoUrl} size={72} />
          <View className="flex-1 gap-1">
            <Text variant="heading">{profile.name}</Text>
            <Text tone="muted">{profile.role === 'court_owner' ? 'Court owner' : 'Player'}. Your role cannot be changed.</Text>
          </View>
        </View>
        <Button title="Change photo" variant="secondary" icon="camera" loading={busy === 'photo'} onPress={() => void changePhoto()} />
      </Card>

      {message ? <Notice tone={message.tone} message={message.text} /> : null}

      <Card>
        <Input label="Name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={80} error={shownName ? problem : undefined} />
      </Card>

      <Card>
        <Text variant="heading">Sports</Text>
        <Text tone="muted">Pick the sports you play and how well you play each, from 1 (new) to 5 (very strong).</Text>
        <View className="flex-row flex-wrap gap-2 pt-1">
          {SPORT_OPTIONS.map((sport) => {
            const on = sports.some((s) => s.sport === sport);
            return (
              <Pressable
                key={sport}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={sportLabel(sport)}
                onPress={() => setSports((list) => toggleSport(list, sport))}
                className={`min-h-11 justify-center rounded-full border px-4 active:opacity-60 ${on ? 'border-fg bg-brand' : 'border-line bg-field'}`}
              >
                <Text variant="label" tone={on ? 'onBrand' : 'default'}>
                  {sportLabel(sport)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {sports.map((s) => (
          <View key={s.sport} className="gap-1 pt-2">
            <Text variant="label">{sportLabel(s.sport)} level</Text>
            <ChipRow
              accessibilityLabel={`${sportLabel(s.sport)} level`}
              options={SKILL_LEVELS.map((level) => ({ value: String(level), label: String(level) }))}
              value={String(s.skillLevel)}
              onChange={(level) => setSports((list) => setSkill(list, s.sport, Number(level) as SkillLevel))}
            />
          </View>
        ))}
      </Card>

      <Button title="Save changes" disabled={!dirty} loading={busy === 'save'} onPress={() => void save()} />

      <Card>
        <Text variant="heading">Home location</Text>
        <Text tone="muted">
          {home.place ? `${home.place.name}. Used to find courts when your phone's location is off.` : 'Not set. Used to find courts when your phone\'s location is off.'}
        </Text>
        <View className="flex-row flex-wrap gap-2 pt-1">
          {CITIES.map((city) => (
            <Pressable
              key={city.name}
              accessibilityRole="button"
              accessibilityLabel={city.name}
              disabled={home.save.isPending}
              onPress={() => void saveHome(city)}
              className={`min-h-11 justify-center rounded-full border px-4 active:opacity-60 ${home.place?.name === city.name ? 'border-fg bg-brand' : 'border-line bg-field'}`}
            >
              <Text variant="label" tone={home.place?.name === city.name ? 'onBrand' : 'default'}>
                {city.name}
              </Text>
            </Pressable>
          ))}
        </View>
        <Button title="Use my current location" variant="secondary" icon="map-pin" loading={home.save.isPending} onPress={() => void useCurrentLocation()} />
      </Card>

      <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}
