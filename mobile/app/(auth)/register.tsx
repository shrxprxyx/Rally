import { type Role, registerSchema } from '@rally/shared';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Input, type InputHandle, Notice, Screen, SegmentedControl, Text } from '../../src/components/ui';
import { userMessage } from '../../src/lib/errors';
import { type FieldErrors, validate } from '../../src/lib/forms';
import { ROLE_HELP, ROLE_LOCKED_NOTE, ROLE_OPTIONS } from '../../src/lib/roles';
import { useAuth } from '../../src/providers/AuthProvider';

export default function Register() {
  const router = useRouter();
  const { signUp } = useAuth();
  const passwordRef = useRef<InputHandle>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('player');
  const [errors, setErrors] = useState<FieldErrors<{ email: string; password: string; role: string }>>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [confirmEmail, setConfirmEmail] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setFormError(undefined);
    const result = validate(registerSchema, { email, password, role });
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    setBusy(true);
    try {
      const outcome = await signUp(result.data.email, result.data.password, result.data.role);
      // Without email confirmation the person is signed in now and the navigator moves on. With it, they must click a link first.
      if (outcome.confirmEmail) setConfirmEmail(true);
    } catch (error) {
      setFormError(userMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen top>
      <View className="gap-2 pt-6">
        <Text variant="display">Create your account</Text>
        <Text tone="muted" className="text-[17px] leading-[26px]">
          It takes a minute.
        </Text>
      </View>

      <View className="gap-5">
        <View className="gap-3">
          <Text variant="label">I am a</Text>
          <SegmentedControl<Role> accessibilityLabel="I am a" value={role} onChange={setRole} options={ROLE_OPTIONS} />
          <Text variant="caption" tone="muted">
            {ROLE_HELP[role]} {ROLE_LOCKED_NOTE}
          </Text>
        </View>
        <Input
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <Input
          label="Password"
          inputRef={passwordRef}
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          hint="At least 8 characters"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {formError ? <Notice message={formError} /> : null}
        {confirmEmail ? <Notice tone="info" message="Check your email for a link to confirm your account, then sign in." /> : null}
        <Button title="Create account" loading={busy} onPress={submit} />
      </View>

      <View className="items-center gap-1">
        <Text tone="muted">Already have an account?</Text>
        <Button title="Sign in" variant="ghost" onPress={() => router.replace('/login')} />
      </View>
    </Screen>
  );
}
