import { Link } from 'expo-router';
import { DirectionsTest } from '../../src/components/DirectionsTest';
import { FoundationCheck } from '../../src/components/FoundationCheck';
import { LocationTest } from '../../src/components/LocationTest';
import { NotificationTest } from '../../src/components/NotificationTest';
import { Card, Screen, Text } from '../../src/components/ui';

// The Phase 0 risk test and the Phase 1 library check, behind a hidden route (long-press the Rally wordmark on the login
// screen). It also works in a release build, so the Phase 0 checks can be repeated on any APK.
export default function Phase0Screen() {
  return (
    <Screen>
      <Text variant="display">Rally</Text>
      <FoundationCheck />
      <Card>
        <Text variant="heading">Device checks</Text>
        <LocationTest />
        <DirectionsTest />
        <NotificationTest />
      </Card>
      <Link href="/debug/ui-gallery" asChild>
        <Card onPress={() => undefined} accessibilityLabel="Open the design system">
          <Text variant="heading">Design system</Text>
          <Text tone="muted">Every component, in both themes</Text>
        </Card>
      </Link>
      <Link href="/debug/scan" asChild>
        <Card onPress={() => undefined} accessibilityLabel="Scan a QR code">
          <Text variant="heading">Scan a QR code</Text>
          <Text tone="muted">Camera check</Text>
        </Card>
      </Link>
    </Screen>
  );
}
