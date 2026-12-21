import { QueryClient } from '@tanstack/react-query';
import { createClient } from '@supabase/supabase-js';
import * as ImagePicker from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../lib/api';
import { ApiError } from '../lib/apiClient';
import { missingEnv, readEnv } from '../lib/env';
import { formatDateTime, formatDistanceKm, formatRupees } from '../lib/format';
import { queryClient } from '../lib/queryClient';

// Phase 1 part 8a: proves the new libraries load and work on a real device. Removed with the Phase 0 screen in 8f.
type Row = { label: string; result: string };

async function run(): Promise<Row[]> {
  const rows: Row[] = [];
  const check = async (label: string, fn: () => Promise<string> | string) => {
    try {
      rows.push({ label, result: `OK ${await fn()}`.trim() });
    } catch (error) {
      rows.push({ label, result: `FAIL ${error instanceof Error ? error.message : String(error)}` });
    }
  };

  const missing = missingEnv();
  rows.push({ label: 'env', result: missing.length === 0 ? 'OK all 3 set' : `MISSING ${missing.join(', ')}` });

  await check('react-query', () => `${new QueryClient().getQueryCache().getAll().length} queries`);
  await check('secure-store', async () => {
    await SecureStore.setItemAsync('rally-check', 'hello');
    const value = await SecureStore.getItemAsync('rally-check');
    await SecureStore.deleteItemAsync('rally-check');
    if (value !== 'hello') throw new Error(`read back ${String(value)}`);
    return 'write, read, delete';
  });
  // Reaches the native side, so it fails if the library was not built into the app.
  await check('image-picker', async () => {
    // Null means no picker result is waiting, which is the normal answer.
    const pending = await ImagePicker.getPendingResultAsync();
    return `native module answered, ${pending === null ? 'nothing pending' : 'a result is pending'}`;
  });
  await check('supabase-js', async () => {
    const env = readEnv();
    const client = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return `client created, session ${data.session ? 'yes' : 'none'}`;
  });
  // A real request with a wrong password: Supabase must answer "Invalid login credentials". That proves URLs, fetch and
  // the network path (adb reverse to the local stack) work with no URL polyfill installed.
  await check('supabase-network', async () => {
    const env = readEnv();
    const client = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await client.auth.signInWithPassword({ email: 'nobody@example.test', password: 'wrong-password' });
    if (!error) throw new Error('expected a login error');
    if (error.message !== 'Invalid login credentials') throw new Error(error.message);
    return 'answered "Invalid login credentials"';
  });
  // Part 8b. A Supabase session is bigger than 2 KB, which SecureStore has warned about, so prove a large value survives.
  await check('secure-store 4 KB', async () => {
    const big = 'x'.repeat(4000);
    await SecureStore.setItemAsync('rally-big', big);
    const back = await SecureStore.getItemAsync('rally-big');
    await SecureStore.deleteItemAsync('rally-big');
    if (back !== big) throw new Error(`read back ${back?.length ?? 'nothing'} characters`);
    return '4000 characters kept';
  });
  await check('format', () => `${formatRupees(12_345_650)} | ${formatDateTime('2030-03-04T04:30:00Z')} | ${formatDistanceKm(0.4)}`);
  await check('query client', () => `retry ${typeof queryClient.getDefaultOptions().queries?.retry}`);
  await check('api public', async () => `health ${JSON.stringify(await api.get('/health'))}`);
  // Signed out, a protected route must come back as a clear "sign in again" error, through the renew-and-give-up path.
  await check('api signed out', async () => {
    const error = await api.get('/me').then(
      () => null,
      (e: unknown) => e,
    );
    if (!(error instanceof ApiError) || error.kind !== 'unauthorized') throw new Error(`got ${String(error)}`);
    return `ApiError ${error.kind}: "${error.message}"`;
  });
  // An answer that is a refusal, not a network fault: an unknown path comes back as 404, and the wrapper must say "client", not "network".
  await check('api refusal', async () => {
    const error = await api.get('/no-such-route').then(
      () => null,
      (e: unknown) => e,
    );
    if (!(error instanceof ApiError) || error.kind !== 'client' || error.status !== 404) throw new Error(`got ${String(error)}`);
    return `${error.kind} ${error.status}`;
  });
  return rows;
}

export function FoundationCheck() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    void run().then((result) => {
      // Also in the log, so the result can be read over USB (`adb logcat -s ReactNativeJS`) without looking at the screen.
      console.log(`[foundation-check] ${JSON.stringify(result)}`);
      setRows(result);
    });
  }, []);

  return (
    <View className="gap-1 rounded-xl bg-white p-4" testID="foundation-check">
      <Text className="text-base font-semibold text-slate-900">Phase 1 libraries</Text>
      {rows === null ? <Text className="text-slate-500">Checking...</Text> : rows.map((r) => (
        <Text key={r.label} className={r.result.startsWith('OK') ? 'text-emerald-700' : 'text-red-600'}>
          {r.label}: {r.result}
        </Text>
      ))}
    </View>
  );
}
