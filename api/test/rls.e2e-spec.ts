import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';

// NFR-7: the app never reads or writes tables directly. Every table has Row Level Security on and no policy, so Supabase's
// own REST endpoint (the one the app's keys can reach) shows nothing and changes nothing. Only the API, which connects with
// its own database login, reaches the data. A table added later without RLS fails here.
const databaseUrl = process.env.DATABASE_URL!;
const supabaseUrl = process.env.SUPABASE_URL!;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let user: Awaited<ReturnType<typeof createAuthUser>>;
let tables: string[] = [];

// `spatial_ref_sys` belongs to PostGIS (a list of coordinate systems) and holds no data of ours.
const NOT_OURS = ['spatial_ref_sys'];

beforeAll(async () => {
  await runMigrations(databaseUrl);
  user = await createAuthUser();
  // The person's own row is the case that matters most: with no policy, even they cannot read it through the REST endpoint.
  await sql`INSERT INTO profiles (id, role, name) VALUES (${user.id}, 'player', 'Rls Check')`;
  tables = (await sql<{ relname: string }[]>`
    SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY 1`)
    .map((r) => r.relname)
    .filter((name) => !NOT_OURS.includes(name));
});

afterAll(async () => {
  await sql`DELETE FROM profiles WHERE id = ${user.id}`;
  await user.remove();
  await sql.end();
});

const rest = (table: string, init: { method?: string; token?: string; body?: object; query?: string } = {}) =>
  fetch(`${supabaseUrl}/rest/v1/${table}${init.query ?? ''}`, {
    method: init.method ?? 'GET',
    headers: { apikey: anonKey, authorization: `Bearer ${init.token ?? anonKey}`, 'content-type': 'application/json', prefer: 'return=representation' },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });

describe('Row Level Security', () => {
  it('is on for every table of ours, with no policy that lets the app in', async () => {
    expect(tables).toContain('profiles');
    const rows = await sql<{ relname: string; rls: boolean }[]>`
      SELECT relname, relrowsecurity AS rls FROM pg_class WHERE relname IN ${sql(tables)} AND relnamespace = 'public'::regnamespace`;
    expect(rows.filter((r) => !r.rls).map((r) => r.relname)).toEqual([]);
    const policies = await sql`SELECT tablename FROM pg_policies WHERE schemaname = 'public'`;
    expect(policies.map((p) => p.tablename)).toEqual([]);
  });

  it('shows no rows of any table to the public key or to a logged-in person, not even their own', async () => {
    for (const table of tables) {
      for (const token of [undefined, user.token]) {
        const res = await rest(table, { token, query: '?select=*&limit=5' });
        const body = res.ok ? await res.json() : [];
        expect(body, `${table} ${token ? 'as a logged-in person' : 'with the public key'}`).toEqual([]);
      }
    }
  });

  it('refuses to add, change or remove rows through the REST endpoint', async () => {
    const own = `?id=eq.${user.id}`;
    expect((await rest('profiles', { method: 'POST', token: user.token, body: { id: user.id, role: 'court_owner', name: 'Taken over' } })).ok).toBe(false);
    expect(await (await rest('profiles', { method: 'PATCH', token: user.token, query: own, body: { role: 'court_owner', name: 'Changed' } })).json().catch(() => [])).toEqual([]);
    expect(await (await rest('profiles', { method: 'DELETE', token: user.token, query: own })).json().catch(() => [])).toEqual([]);
    const [row] = await sql`SELECT role, name FROM profiles WHERE id = ${user.id}`;
    expect(row).toEqual({ role: 'player', name: 'Rls Check' });
  });
});
