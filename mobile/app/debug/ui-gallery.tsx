import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ApiError } from '../../src/lib/apiClient';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyView,
  ErrorView,
  Icon,
  Input,
  LoadingView,
  Screen,
  SegmentedControl,
  StatCard,
  Text,
  type BadgeTone,
} from '../../src/components/ui';

// Part 8c: every UI kit component in every state, to look at on a real device. It lives with the other debug screens.
const TONES: BadgeTone[] = ['neutral', 'success', 'warning', 'danger', 'info'];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3">
      <Text variant="label" tone="muted" className="uppercase" style={{ letterSpacing: 0.8 }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export default function UiGallery() {
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'player' | 'owner'>('player');
  const [presses, setPresses] = useState(0);
  const press = () => setPresses((n) => n + 1);

  function simulate() {
    setLoading(true);
    setTimeout(() => setLoading(false), 2000);
  }

  return (
    <Screen testID="ui-gallery">
      <Stack.Screen options={{ title: '' }} />

      <View className="gap-1">
        <Text variant="hero">Design system</Text>
        <Text tone="muted">Dark only. White for the main action, colour only for meaning.</Text>
      </View>

      <Section title="Example: a court in a list">
        <Card onPress={press} accessibilityLabel="Badminton Court 1, Indiranagar Sports Hub, 1.2 km away, from 400 rupees an hour">
          <View className="flex-row items-start justify-between gap-3">
            <View className="flex-1 gap-0.5">
              <Text variant="heading">Badminton Court 1</Text>
              <Text variant="caption" tone="muted">
                Indiranagar Sports Hub
              </Text>
            </View>
            <Badge label="Open now" tone="success" />
          </View>
          <View className="mt-2 flex-row items-center gap-4">
            <View className="flex-row items-center gap-1.5">
              <Icon name="map-pin" size={15} tone="fgMuted" />
              <Text variant="caption" tone="muted">
                1.2 km
              </Text>
            </View>
            <View className="flex-row items-center gap-1.5">
              <Icon name="clock" size={15} tone="fgMuted" />
              <Text variant="caption" tone="muted">
                6:00 am - 10:00 pm
              </Text>
            </View>
          </View>
          <View className="mt-3 flex-row items-baseline justify-between border-t border-line pt-3">
            <Text variant="caption" tone="muted">
              From
            </Text>
            <Text variant="title">
              ₹400<Text variant="caption" tone="muted"> / hour</Text>
            </Text>
          </View>
        </Card>
      </Section>

      <Section title="Stat cards and avatar">
        <View className="flex-row items-center justify-between">
          <Text variant="title">Today&apos;s overview</Text>
          <Avatar name="Asha Nair" />
        </View>
        <StatCard label="Bookings today" value={6} />
        <StatCard label="Pending requests" value={0} />
      </Section>

      <Section title="Type">
        <Card>
          <Text variant="hero">Hero 44</Text>
          <Text variant="display">Display 32</Text>
          <Text variant="title">Title 26</Text>
          <Text variant="heading">Heading 18</Text>
          <Text>Body 16. Book a court, split the cost and play.</Text>
          <Text variant="label">Label 14</Text>
          <Text variant="caption" tone="muted">
            Caption 13, for hints and details
          </Text>
        </Card>
      </Section>

      <Section title="Buttons">
        <Button title="Book this slot" onPress={press} />
        <Button title="Scan" variant="secondary" icon="maximize" onPress={press} />
        <Button title="Not now" variant="ghost" onPress={press} />
        <Button title="Cancel booking" variant="danger" onPress={press} />
        <Button title="Pay now" disabled onPress={press} />
        <Button title={loading ? 'Booking' : 'Tap to see loading'} loading={loading} onPress={simulate} />
        <Text variant="caption" tone="muted">
          Presses counted: {presses}
        </Text>
      </Section>

      <Section title="Inputs">
        <Input label="Email" icon="mail" placeholder="you@example.com" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Input
          label="Password"
          icon="lock"
          placeholder="Enter your password"
          value={password}
          onChangeText={setPassword}
          hint="At least 8 characters"
          secureTextEntry
          error={password.length > 0 && password.length < 8 ? 'Use at least 8 characters' : undefined}
        />
        <Input label="Name" icon="user" value="" onChangeText={() => undefined} error="Enter your name" />
        <Input label="Court" icon="map-pin" value="Indiranagar Sports Hub" onChangeText={() => undefined} editable={false} />
      </Section>

      <Section title="Choice">
        <SegmentedControl<'player' | 'owner'>
          accessibilityLabel="I am a"
          value={role}
          onChange={setRole}
          options={[
            { value: 'player', label: 'Player' },
            { value: 'owner', label: 'Court owner' },
          ]}
        />
      </Section>

      <Section title="Badges">
        <View className="flex-row flex-wrap gap-2">
          {TONES.map((tone) => (
            <Badge key={tone} label={tone} tone={tone} />
          ))}
        </View>
      </Section>

      <Section title="Loading, empty and error">
        <Card padded={false}>
          <LoadingView label="Loading courts" />
        </Card>
        <Card padded={false}>
          <EmptyView icon="calendar" title="No bookings yet" message="When you book a court it will show up here." actionLabel="Find a court" onAction={press} />
        </Card>
        <Card padded={false}>
          <ErrorView error={new ApiError('network', "Can't reach Rally. Check your internet connection and try again.")} onRetry={press} />
        </Card>
      </Section>
    </Screen>
  );
}
