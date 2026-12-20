import { randomUUID } from 'node:crypto';

// Creates a real, confirmed Supabase user and signs in, so tests send the same kind of token the app does.
// Needs the local Supabase stack (`supabase start`) and the keys in .env.
export async function createAuthUser() {
  const url = process.env.SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
  const admin = { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, 'content-type': 'application/json' };

  const email = `test-${randomUUID()}@example.test`;
  const password = randomUUID();

  const created = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: admin,
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!created.ok) throw new Error(`Could not create test user: ${created.status} ${await created.text()}`);
  const { id } = (await created.json()) as { id: string };

  const login = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!login.ok) throw new Error(`Could not sign in test user: ${login.status} ${await login.text()}`);
  const { access_token: token } = (await login.json()) as { access_token: string };

  return {
    id,
    token,
    async remove() {
      await fetch(`${url}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: admin });
    },
  };
}
