import { QueryClient } from '@tanstack/react-query';
import { createClient } from '@supabase/supabase-js';
import * as ImagePicker from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { missingEnv, readEnv } from '../lib/env';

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
  await check('api', async () => {
    const res = await fetch(`${readEnv().apiUrl}/v1/health`);
    return `health ${res.status}`;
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
