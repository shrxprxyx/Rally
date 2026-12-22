import { Linking } from 'react-native';
import { Button } from './ui';

// Opens Google Maps with no API key (spec DIS-4). Coordinates are a sample point.
const SAMPLE = { lat: 12.9716, lng: 77.5946 };

export function DirectionsTest() {
  return (
    <Button
      title="Get Directions"
      onPress={() =>
        Linking.openURL(
          `https://www.google.com/maps/dir/?api=1&destination=${SAMPLE.lat},${SAMPLE.lng}`,
        )
      }
    />
  );
}
