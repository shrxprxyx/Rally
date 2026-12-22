import { type Role, profileSetupSchema } from '@rally/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { Wordmark } from '../src/components/Wordmark';
import { Button, Input, Notice, Screen, SegmentedControl, Text } from '../src/components/ui';
import { userMessage } from '../src/lib/errors';
import { type FieldErrors, validate } from '../src/lib/forms';
import { ROLE_HELP, ROLE_LOCKED_NOTE, ROLE_OPTIONS } from '../src/lib/roles';
import { useAuth } from '../src/providers/AuthProvider';

// The last step of a new account: a name, and the role if it was not chosen on the register screen (or the app was closed
// in between). Once saved, the role is locked, so the screen says so before the person commits.
export default function ProfileSetup() {
  const { createProfile, pendingRole, signOut, email } = useAuth();
  const [role, setRole] = useState<Role>(pendingRole ?? 'player');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<FieldErrors<{ name: string; role: string }>>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setFormError(undefined);
    const result = validate(profileSetupSchema, { role, name });
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    setBusy(true);
    try {
      await createProfile(result.data);
      // The profile exists now: the navigator moves on to the right home by itself.
    } catch (error) {
      setFormError(userMessage(error));
      setBusy(false);
    }
  }

  return (
    <Screen top centered>
      <Wordmark />

      <View className="gap-2 pt-4">
        <Text variant="hero">Set up your profile</Text>
        <Text tone="muted">Almost there. Tell us who you are.</Text>
        {email ? (
          <Text variant="caption" tone="muted" numberOfLines={1} ellipsizeMode="middle">
            Signed in as {email}
          </Text>
        ) : null}
      </View>

      <View className="gap-5">
        <Input
          label="Your name"
          icon="user"
          placeholder="Asha Nair"
          value={name}
          onChangeText={setName}
          error={errors.name}
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <View className="gap-3">
          <Text variant="label">I am a</Text>
          <SegmentedControl<Role> accessibilityLabel="I am a" value={role} onChange={setRole} options={ROLE_OPTIONS} />
          <Text variant="caption" tone="muted">
            {ROLE_HELP[role]} {ROLE_LOCKED_NOTE}
          </Text>
        </View>
        {formError ? <Notice message={formError} /> : null}
        <Button title="Continue" loading={busy} onPress={submit} />
      </View>

      <Button title="Sign out" variant="ghost" onPress={() => void signOut()} />
    </Screen>
  );
}
