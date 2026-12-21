import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { readEnv } from './env';

const env = readEnv();

// The login session lives in the phone's secure storage (Android Keystore), not in plain app storage.
const secureStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

// Used for login and, later, court photo uploads only. Everything else goes through the API (SRS 7).
// There are no links to open the app from a sign-in page, so `detectSessionInUrl` is off.
// The AuthProvider (part 8d) stops and starts token renewal as the app goes to the background and back.
export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey, {
  auth: { storage: secureStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
