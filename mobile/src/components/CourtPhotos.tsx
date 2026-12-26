import * as ImagePicker from 'expo-image-picker';
import { Alert, Image, Pressable, View } from 'react-native';
import { useAddCourtPhotos, useRemoveCourtPhoto } from '../hooks/useFacilities';
import { MAX_PHOTOS, roomFor, uploadSummary } from '../lib/courtPhotos';
import type { OwnerCourt } from '../lib/facilities';
import { Button, Card, Icon, Notice, Text, errorMessage } from './ui';

// OWN-3: a court's photos. Pick up to ten from the gallery; each is uploaded straight to storage and then added to the court.
// Players see them first on the court's card and details.
export function CourtPhotos({ court }: { court: OwnerCourt }) {
  const add = useAddCourtPhotos(court.facilityId, court.id);
  const remove = useRemoveCourtPhoto(court.facilityId, court.id);
  const photos = [...court.images].sort((a, b) => a.position - b.position);
  const room = roomFor(photos.length);

  async function pick() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 0.8 });
    if (picked.canceled || picked.assets.length === 0) return;
    add.mutate(picked.assets.slice(0, room));
  }

  const confirmRemove = (id: string, number: number) =>
    Alert.alert(`Remove photo ${number}?`, 'Players will no longer see it.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(id) },
    ]);

  const summary = add.data ? uploadSummary(add.data) : undefined;
  return (
    <Card>
      <Text variant="heading">Photos</Text>
      <Text tone="muted">{photos.length === 0 ? 'Courts with photos get more bookings. Add up to ' + MAX_PHOTOS + '.' : `${photos.length} of ${MAX_PHOTOS}. The first one is the cover.`}</Text>
      {photos.length > 0 ? (
        <View className="flex-row flex-wrap gap-2 pt-1">
          {photos.map((photo, index) => (
            <View key={photo.id} className="aspect-square w-[31%] overflow-hidden rounded-2xl border border-line bg-field">
              <Image source={{ uri: photo.url }} accessibilityLabel={`Court photo ${index + 1}`} className="h-full w-full" resizeMode="cover" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove photo ${index + 1}`}
                disabled={remove.isPending}
                onPress={() => confirmRemove(photo.id, index + 1)}
                className="absolute right-1 top-1 h-9 w-9 items-center justify-center rounded-full bg-black/70 active:opacity-60"
              >
                <Icon name="x" size={18} tone="fg" />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {summary ? <Notice tone={summary.tone} message={summary.text} /> : null}
      {add.isError ? <Notice message={errorMessage(add.error)} /> : null}
      {remove.isError ? <Notice message={errorMessage(remove.error)} /> : null}
      <Button title={room === 0 ? `Photo limit reached (${MAX_PHOTOS})` : photos.length === 0 ? 'Add photos' : 'Add more photos'} variant="secondary" icon="image" disabled={room === 0} loading={add.isPending} onPress={() => void pick()} />
    </Card>
  );
}
