import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, ErrorView, Input, LoadingView, Screen, SegmentedControl, Text } from '../src/components/ui';
import { userMessage } from '../src/lib/errors';
import { useAuth } from '../src/providers/AuthProvider';
import type { Role } from '@rally/shared';

// Part 8d: proves sign-in, sign-up, profile setup, sign-out and session restore on a real phone, before the real
// screens exist (8e). Removed in 8f.
export default function AuthDebug() {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('player');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [note, setNote] = useState<string | undefined>();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    setNote(undefined);
    try {
      await action();
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen testID="auth-debug">
      <Stack.Screen options={{ title: '' }} />
      <View className="gap-1">
        <Text variant="display">Account</Text>
        <Text tone="muted" testID="auth-status">
          Status: {auth.status}
        </Text>
      </View>

      {auth.status === 'loading' ? <LoadingView label="Loading your account" /> : null}

      {auth.status === 'profileError' ? <ErrorView error={auth.profileError} onRetry={auth.retryProfile} /> : null}

      {auth.status === 'signedOut' ? (
        <View className="gap-4">
          <Input label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry hint="At least 8 characters" error={error} />
          <Button title="Sign in" loading={busy} onPress={() => run(() => auth.signIn(email, password))} />
          <Button
            title="Create account"
            variant="secondary"
            disabled={busy}
            onPress={() =>
              run(async () => {
                const { confirmEmail } = await auth.signUp(email, password);
                if (confirmEmail) setNote('Check your email for a link to confirm your account.');
              })
            }
          />
          {note ? <Text tone="muted">{note}</Text> : null}
        </View>
      ) : null}

      {auth.status === 'needsProfile' ? (
        <View className="gap-4">
          <Text tone="muted">Signed in as {auth.email}. Finish setting up your account.</Text>
          <SegmentedControl<Role>
            accessibilityLabel="I am a"
            value={role}
            onChange={setRole}
            options={[
              { value: 'player', label: 'Player' },
              { value: 'court_owner', label: 'Court owner' },
            ]}
          />
          <Input label="Name" value={name} onChangeText={setName} autoComplete="name" error={error} />
          <Button title="Finish setup" loading={busy} onPress={() => run(() => auth.createProfile({ role, name }))} />
          <Button title="Sign out" variant="ghost" onPress={() => run(auth.signOut)} />
        </View>
      ) : null}

      {auth.status === 'ready' && auth.profile ? (
        <View className="gap-4">
          <Card>
            <Text variant="heading" testID="profile-name">
              {auth.profile.name}
            </Text>
            <Text tone="muted" testID="profile-role">
              Role: {auth.profile.role}
            </Text>
            <Text variant="caption" tone="muted">
              {auth.email}
            </Text>
          </Card>
          <Button title="Sign out" variant="secondary" onPress={() => run(auth.signOut)} />
        </View>
      ) : null}
    </Screen>
  );
}
