import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createFixtures, PRICE_PAISE, walletState } from './db-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// The Phase 1 gate (BKG-2): many players fire at one slot, and exactly one gets it.
const CONCURRENT_REQUESTS = 50;

const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let f: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  f = await createFixtures(sql);
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  await f.cleanup();
  await sql.end();
});

const body = (day: number, hour: number) => ({ courtId: f.courtId, sport: 'badminton', ...slot(day, hour) });
const rowCount = async (day: number, hour: number) => {
  const { startTime } = slot(day, hour);
  const [row] = await sql`SELECT count(*)::int AS n FROM bookings WHERE court_id = ${f.courtId} AND start_time = ${startTime}`;
  return row!.n as number;
};

describe('POST /v1/bookings under concurrency', () => {
  it('gives one slot to exactly one of many simultaneous requests', async () => {
    const client = api(url, f.playerToken);
    const before = (await walletState(sql, f.playerId)).balance;
    const responses = await Promise.all(Array.from({ length: CONCURRENT_REQUESTS }, () => client.post('/bookings', body(10, 10))));
    const statuses = responses.map((r) => r.status);

    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(CONCURRENT_REQUESTS - 1);
    const conflict = await responses.find((r) => r.status === 409)!.json();
    expect(conflict).toMatchObject({ statusCode: 409, code: 'SLOT_TAKEN' });
    expect(await rowCount(10, 10)).toBe(1);
    // Only the winner pays: everyone else lost at the insert, before the wallet was touched.
    expect((await walletState(sql, f.playerId)).balance).toBe(before - PRICE_PAISE);
  });

  it('lets back-to-back slots both succeed', async () => {
    const client = api(url, f.playerToken);
    const first = await client.post('/bookings', body(11, 10));
    const second = await client.post('/bookings', body(11, 11));
    expect([first.status, second.status]).toEqual([201, 201]);
  });

  it('lets simultaneous requests for adjacent slots both succeed', async () => {
    const client = api(url, f.playerToken);
    const responses = await Promise.all([client.post('/bookings', body(12, 10)), client.post('/bookings', body(12, 11))]);
    expect(responses.map((r) => r.status)).toEqual([201, 201]);
  });

  it('frees the slot again after a cancellation', async () => {
    const client = api(url, f.playerToken);
    expect((await client.post('/bookings', body(13, 10))).status).toBe(201);
    await sql`UPDATE bookings SET status = 'cancelled' WHERE court_id = ${f.courtId} AND start_time = ${slot(13, 10).startTime}`;
    expect((await client.post('/bookings', body(13, 10))).status).toBe(201);
  });
});
