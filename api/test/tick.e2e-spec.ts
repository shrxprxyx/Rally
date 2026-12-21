import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { createFixtures, PRICE_PAISE, walletState } from './db-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// OWN-8: a request nobody answers expires and is refunded. The tick is what makes it happen.
const SECRET = 'test-tick-secret-0123456789';
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let f: Awaited<ReturnType<typeof createFixtures>>;
let ana: Awaited<ReturnType<typeof createAuthUser>>;

beforeAll(async () => {
  process.env.INTERNAL_TICK_SECRET = SECRET;
  await runMigrations(databaseUrl);
  f = await createFixtures(sql);
  ana = await createAuthUser();
  await sql`INSERT INTO profiles (id, role, name) VALUES (${ana.id}, 'court_owner', 'Ana')`;
  await sql`UPDATE facilities SET owner_id = ${ana.id} WHERE id = (SELECT facility_id FROM courts WHERE id = ${f.courtId})`;
  await sql`UPDATE courts SET requires_approval = true WHERE id = ${f.courtId}`;
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  await f.cleanup();
  await sql`DELETE FROM profiles WHERE id = ${ana.id}`;
  await sql.end();
  await ana.remove();
  delete process.env.INTERNAL_TICK_SECRET;
});

const player = () => api(url, f.playerToken);
// `tick()` sends the right secret. `tick(null)` sends none. Anything else is sent as given.
const tick = (secret: string | null = SECRET) =>
  fetch(`${url}/v1/internal/tick`, { method: 'POST', headers: secret === null ? {} : { 'x-internal-secret': secret } });
const status = async (id: string) => ((await sql`SELECT status FROM bookings WHERE id = ${id}`)[0] as { status: string }).status;
const wallet = () => walletState(sql, f.playerId);

// A pending booking that has already waited `minutesAgo` minutes.
async function pendingFor(day: number, minutesAgo: number) {
  const res = await player().post('/bookings', { courtId: f.courtId, sport: 'badminton', ...slot(day, 10) });
  expect(res.status).toBe(201);
  const { id } = await res.json();
  await sql`UPDATE bookings SET created_at = now() - make_interval(mins => ${minutesAgo}) WHERE id = ${id}`;
  return id as string;
}

describe('POST /v1/internal/tick: who may call it', () => {
  it('needs the secret, and no login', async () => {
    expect((await tick(null)).status).toBe(401);
    expect((await tick('')).status).toBe(401);
    expect((await tick('wrong-secret-0123456789')).status).toBe(401);
    expect((await tick(SECRET.slice(0, 8))).status).toBe(401);
    // A logged-in user's token is not the secret.
    const asUser = await fetch(`${url}/v1/internal/tick`, { method: 'POST', headers: { authorization: `Bearer ${f.playerToken}` } });
    expect(asUser.status).toBe(401);
    expect((await tick()).status).toBe(200);
  });
});

describe('POST /v1/internal/tick: expiry', () => {
  it('expires a request that waited 30 minutes, refunds it in full and frees the slot', async () => {
    const start = (await wallet()).balance;
    const id = await pendingFor(60, 31);
    expect((await wallet()).balance).toBe(start - PRICE_PAISE);

    const res = await tick();
    expect(res.status).toBe(200);
    expect(((await res.json()) as { bookings: { expired: number } }).bookings.expired).toBeGreaterThanOrEqual(1);
    expect(await status(id)).toBe('expired');
    const after = await wallet();
    expect(after.balance).toBe(start);
    expect(after.balance).toBe(after.ledger);
    expect((await player().post('/bookings', { courtId: f.courtId, sport: 'badminton', ...slot(60, 10) })).status).toBe(201);
  });

  it('leaves a request that has waited less than 30 minutes, and bookings that are not waiting', async () => {
    const fresh = await pendingFor(61, 29);
    const before = await wallet();
    await tick();
    expect(await status(fresh)).toBe('pending');
    expect(await wallet()).toEqual(before);

    await sql`UPDATE courts SET requires_approval = false WHERE id = ${f.courtId}`;
    const confirmed = (await (await player().post('/bookings', { courtId: f.courtId, sport: 'badminton', ...slot(62, 10) })).json()).id as string;
    await sql`UPDATE courts SET requires_approval = true WHERE id = ${f.courtId}`;
    await sql`UPDATE bookings SET created_at = now() - interval '5 hours' WHERE id = ${confirmed}`;
    await tick();
    expect(await status(confirmed)).toBe('confirmed');
  });

  it('refunds once when the tick runs again, or many times at once', async () => {
    const id = await pendingFor(63, 45);
    const start = await wallet();
    const results = await Promise.all([1, 2, 3].map(() => tick()));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect((await tick()).status).toBe(200);
    expect(await status(id)).toBe('expired');
    const after = await wallet();
    expect(after.balance).toBe(start.balance + PRICE_PAISE);
    expect(after.balance).toBe(after.ledger);
    const [{ n }] = (await sql`SELECT count(*)::int AS n FROM wallet_transactions WHERE booking_id = ${id} AND type = 'refund'`) as unknown as [{ n: number }];
    expect(n).toBe(1);
  });

  it('does not undo an answer the owner gave first', async () => {
    const id = await pendingFor(64, 40);
    expect((await api(url, ana.token).post(`/owner/bookings/${id}/approve`, {})).status).toBe(200);
    const before = await wallet();
    await tick();
    expect(await status(id)).toBe('confirmed');
    expect(await wallet()).toEqual(before);
  });

  it('makes a late approve or reject fail with a clear error', async () => {
    const id = await pendingFor(65, 50);
    await tick();
    for (const action of ['approve', 'reject']) {
      const res = await api(url, ana.token).post(`/owner/bookings/${id}/${action}`, {});
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body).toMatchObject({ code: 'BOOKING_NOT_PENDING' });
      expect(body.message).toContain('expired');
    }
    expect(await status(id)).toBe('expired');
  });
});
