import { Link } from 'expo-router';
import { DirectionsTest } from '../src/components/DirectionsTest';
import { FoundationCheck } from '../src/components/FoundationCheck';
import { LocationTest } from '../src/components/LocationTest';
import { NotificationTest } from '../src/components/NotificationTest';
import { Card, Screen, Text } from '../src/components/ui';

// Phase 0 risk test, plus the Phase 1 library check. Moved behind a debug route in part 8f.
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
      <Link href="/ui-gallery" asChild>
        <Card onPress={() => undefined} accessibilityLabel="Open the design system">
          <Text variant="heading">Design system</Text>
          <Text tone="muted">Every component, in both themes</Text>
        </Card>
      </Link>
      <Link href="/auth-debug" asChild>
        <Card onPress={() => undefined} accessibilityLabel="Open the account check">
          <Text variant="heading">Account</Text>
          <Text tone="muted">Sign in, sign up and profile check</Text>
        </Card>
      </Link>
      <Link href="/scan" asChild>
        <Card onPress={() => undefined} accessibilityLabel="Scan a QR code">
          <Text variant="heading">Scan a QR code</Text>
          <Text tone="muted">Camera check</Text>
        </Card>
      </Link>
    </Screen>
  );
}
