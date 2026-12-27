import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';

// NFR-7: the app never reads or writes tables directly. Every table has Row Level Security on and no policy, so Supabase's
// own REST endpoint (the one the app's keys can reach) shows nothing and changes nothing. Only the API, which connects with
// its own database login, reaches the data. A table added later without RLS fails here.
//
// The REST endpoint reads Supabase's own database, so this test must use that same database. Locally DATABASE_URL already is
// it. In CI the other API tests use a separate PostgreSQL service, so CI sets SUPABASE_DB_URL to Supabase's database
// (port 54322) and this test migrates and checks that one. Without it, every REST answer would be 404 and prove nothing.
const databaseUrl = process.env.SUPABASE_DB_URL ?? process.env.DATABASE_URL!;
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
  await waitForRestToKnow(tables);
  await expectRestToReadThisDatabase();
});

// The positive control. The service-role key skips Row Level Security, so the REST endpoint must find the row inserted above.
// If it does not, it is reading some other database and "no rows" below would mean nothing.
async function expectRestToReadThisDatabase() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${user.id}&select=id`, { headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` } });
  const found = res.ok ? ((await res.json()) as unknown[]) : [];
  if (found.length !== 1) {
    throw new Error('The REST service cannot see the row this test inserted, so it is reading a different database. In CI set SUPABASE_DB_URL to the Supabase database (port 54322).');
  }
}

// The REST service reads the table list once and keeps it. Where it started before the migrations ran (CI), it does not know
// our tables and answers 404 to everything, which would make every check below pass for the wrong reason. So ask it to reload,
// and wait until it answers for each table with anything but 404.
async function waitForRestToKnow(names: string[]) {
  await sql`NOTIFY pgrst, 'reload schema'`;
  const deadline = Date.now() + 15_000;
  let missing = names;
  while (Date.now() < deadline) {
    const statuses = await Promise.all(names.map(async (name) => [name, (await rest(name, { query: '?limit=1' })).status] as const));
    missing = statuses.filter(([, status]) => status === 404).map(([name]) => name);
    if (missing.length === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The REST service does not know these tables after a schema reload, so the checks would prove nothing: ${missing.join(', ')}`);
}

// What a request returned, with an error counting as "no rows": the point is that nothing comes back.
const rows = async (res: Response) => (res.ok ? ((await res.json()) as unknown[]) : []);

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
        expect(await rows(res), `${table} ${token ? 'as a logged-in person' : 'with the public key'}`).toEqual([]);
      }
    }
  });

  it('refuses to add, change or remove rows through the REST endpoint', async () => {
    const own = `?id=eq.${user.id}`;
    expect((await rest('profiles', { method: 'POST', token: user.token, body: { id: user.id, role: 'court_owner', name: 'Taken over' } })).ok).toBe(false);
    expect(await rows(await rest('profiles', { method: 'PATCH', token: user.token, query: own, body: { role: 'court_owner', name: 'Changed' } }))).toEqual([]);
    expect(await rows(await rest('profiles', { method: 'DELETE', token: user.token, query: own }))).toEqual([]);
    const [row] = await sql`SELECT role, name FROM profiles WHERE id = ${user.id}`;
    expect(row).toEqual({ role: 'player', name: 'Rls Check' });
  });
});
