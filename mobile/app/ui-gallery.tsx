import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ApiError } from '../src/lib/apiClient';
import { Badge, Button, Card, EmptyView, ErrorView, Input, LoadingView, type BadgeTone } from '../src/components/ui';

// Part 8c: every UI kit component in every state, on one screen, to look at on a real device. Removed in 8f.
const TONES: BadgeTone[] = ['neutral', 'success', 'warning', 'danger', 'info'];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="text-lg font-bold text-slate-900">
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
  const [presses, setPresses] = useState(0);

  function simulate() {
    setLoading(true);
    setTimeout(() => setLoading(false), 2000);
  }

  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerClassName="gap-8 p-4 pb-16" testID="ui-gallery">
      <Section title="Button">
        <Button title="Book this slot" onPress={() => setPresses((n) => n + 1)} />
        <Button title="Cancel booking" variant="danger" onPress={() => setPresses((n) => n + 1)} />
        <Button title="Not now" variant="secondary" onPress={() => setPresses((n) => n + 1)} />
        <Button title="Pay now" disabled onPress={() => setPresses((n) => n + 1)} />
        <Button title={loading ? 'Booking' : 'Tap: loading for 2 seconds'} loading={loading} onPress={simulate} />
        <Button title="Delete" accessibilityLabel="Delete this court photo" variant="danger" onPress={() => setPresses((n) => n + 1)} />
        <Text className="text-slate-600">Presses counted: {presses}</Text>
      </Section>

      <Section title="Input">
        <Input label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Input
          label="Password"
          value={password}
          onChangeText={setPassword}
          hint="At least 8 characters"
          secureTextEntry
          error={password.length > 0 && password.length < 8 ? 'Use at least 8 characters' : undefined}
        />
        <Input label="Name" value="" onChangeText={() => undefined} error="Enter your name" />
        <Input label="Court" value="Indiranagar Sports Hub" onChangeText={() => undefined} editable={false} />
      </Section>

      <Section title="Card">
        <Card>
          <Text className="text-base font-semibold text-slate-900">Badminton Court 1</Text>
          <Text className="text-slate-600">Indiranagar Sports Hub, 1.2 km</Text>
        </Card>
        <Card onPress={() => setPresses((n) => n + 1)} accessibilityLabel="Koramangala Courts, football turf, open the court">
          <Text className="text-base font-semibold text-slate-900">Football Turf (tap me)</Text>
          <Text className="text-slate-600">Koramangala Courts, 4.8 km</Text>
        </Card>
      </Section>

      <Section title="Badge">
        <View className="flex-row flex-wrap gap-2">
          {TONES.map((tone) => (
            <Badge key={tone} label={tone} tone={tone} />
          ))}
        </View>
      </Section>

      <Section title="Loading, empty and error">
        <Card>
          <LoadingView label="Loading courts" />
        </Card>
        <Card>
          <EmptyView title="No bookings yet" message="When you book a court it will show up here." actionLabel="Find a court" onAction={() => setPresses((n) => n + 1)} />
        </Card>
        <Card>
          <ErrorView error={new ApiError('network', "Can't reach Rally. Check your internet connection and try again.")} onRetry={() => setPresses((n) => n + 1)} />
        </Card>
      </Section>
    </ScrollView>
  );
}
