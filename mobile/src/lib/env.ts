// The only place the app reads its configuration. Each variable is written out in full, because Expo swaps
// `process.env.EXPO_PUBLIC_NAME` for its value when it builds the app and does not see computed names.
// Anything starting with EXPO_PUBLIC_ is readable inside the APK, so never put a secret here.
const raw = {
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
};

export type Env = { apiUrl: string; supabaseUrl: string; supabaseAnonKey: string };

// Names of the variables that are missing or empty, so the message can say exactly what to fix.
export function missingEnv(source: Record<string, string | undefined> = raw): string[] {
  return Object.entries(source)
    .filter(([, value]) => !value?.trim())
    .map(([name]) => name);
}

export function readEnv(source: Record<string, string | undefined> = raw): Env {
  const missing = missingEnv(source);
  if (missing.length > 0) {
    throw new Error(`Missing ${missing.join(', ')}. Set them in .env (see .env.example) and restart Expo with --clear.`);
  }
  return {
    // No trailing slash, so paths can always be added with a leading one.
    apiUrl: source.EXPO_PUBLIC_API_URL!.trim().replace(/\/+$/, ''),
    supabaseUrl: source.EXPO_PUBLIC_SUPABASE_URL!.trim().replace(/\/+$/, ''),
    supabaseAnonKey: source.EXPO_PUBLIC_SUPABASE_ANON_KEY!.trim(),
  };
}
