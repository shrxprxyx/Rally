import { createApiClient } from './apiClient';
import { readEnv } from './env';
import { supabase } from './supabase';

// The app's API client: the generic client from apiClient.ts, joined to the Supabase session.
export const api = createApiClient({
  baseUrl: readEnv().apiUrl,
  getToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
  refreshSession: async () => {
    const { data, error } = await supabase.auth.refreshSession();
    return error ? null : (data.session?.access_token ?? null);
  },
  // The session is gone for good. A local sign-out is enough: it clears the stored session and tells the AuthProvider,
  // which sends the user to the login screen. Asking the server to end a session it no longer knows would only fail.
  onSessionExpired: async () => {
    await supabase.auth.signOut({ scope: 'local' });
  },
});
