import { signInSchema } from '@rally/shared';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Wordmark } from '../../src/components/Wordmark';
import { Button, Input, type InputHandle, Notice, Screen, Text } from '../../src/components/ui';
import { type FieldErrors, validate } from '../../src/lib/forms';
import { userMessage } from '../../src/lib/errors';
import { useAuth } from '../../src/providers/AuthProvider';

export default function Login() {
  const router = useRouter();
  const { signIn } = useAuth();
  const passwordRef = useRef<InputHandle>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors<{ email: string; password: string }>>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setFormError(undefined);
    const result = validate(signInSchema, { email, password });
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    setBusy(true);
    try {
      await signIn(result.data.email, result.data.password);
      // Signed in: the navigator moves on by itself, and this screen goes away.
    } catch (error) {
      setFormError(userMessage(error));
      setBusy(false);
    }
  }

  return (
    <Screen top>
      <View className="gap-3 pt-10">
        <Wordmark onLongPress={() => router.push('/debug')} />
        <Text tone="muted" className="text-[17px] leading-[26px]">
          Book a court. Find a game.
        </Text>
      </View>

      <View className="gap-4">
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
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {formError ? <Notice message={formError} /> : null}
        <Button title="Sign in" loading={busy} onPress={submit} />
      </View>

      <View className="items-center gap-1">
        <Text tone="muted">New to Rally?</Text>
        <Button title="Create an account" variant="ghost" onPress={() => router.push('/register')} />
      </View>
    </Screen>
  );
}
