import { useState } from 'react';
import { Linking, View } from 'react-native';
import { Button, Notice } from './ui';

// Opens Google Maps with directions to the place, with no API key (DIS-4). It is an ordinary web address, so a phone without
// the Maps app opens it in the browser instead.
export function DirectionsButton({ lat, lng }: { lat: number; lng: number }) {
  const [failed, setFailed] = useState(false);

  async function open() {
    setFailed(false);
    try {
      await Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
    } catch {
      setFailed(true);
    }
  }

  return (
    <View className="gap-3">
      <Button title="Get directions" icon="navigation" variant="secondary" onPress={() => void open()} />
      {failed ? <Notice message="We could not open Maps on this phone." /> : null}
    </View>
  );
}
