import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { createFixtures } from './db-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// OWN-9: revenue and occupancy, checked against numbers worked out by hand.
//
// Ana's court is open 06:00-22:00 in 60-minute slots, every day: 16 hours a day. The range is two days, D and D+1.
//   D    10:00  confirmed   40000
//   D    11:00  completed   40000
//   D+1  10:00  cancelled   40000, 20000 refunded (a late player cancel: Ana keeps half)
//   D+1  11:00  rejected    40000, 40000 refunded
//   D+1  12:00  pending     40000 (not earned yet)
//   D    14:00-16:00  maintenance block (2 hours)
// Revenue  = 40000 + 40000 + (40000 - 20000) + 0 + 0 + 0 = 100000
// Booked   = the confirmed and the completed booking = 2 hours
// Sellable = 2 days x 16 h - 2 h block = 30 hours
// Occupancy = 2 / 30 = 0.0667
// Outside all of that: a confirmed booking on D+5, and a confirmed booking of 99999 on Ben's court on D.
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let f: Awaited<ReturnType<typeof createFixtures>>;
let ana: Awaited<ReturnType<typeof createAuthUser>>;
let ben: Awaited<ReturnType<typeof createAuthUser>>;
let benFacility: string;
let benCourt: string;
const D = 70;

const dateOf = (day: number) => new Date(Date.parse(slot(day, 12).startTime) + 330 * 60_000).toISOString().slice(0, 10);

async function addBooking(day: number, hour: number, status: string, amount: number, refund = 0, courtId: string = f.courtId) {
  const { startTime, endTime } = slot(day, hour);
  const [row] = await sql`INSERT INTO bookings (court_id, profile_id, kind, sport, status, start_time, end_time, amount_paise)
    VALUES (${courtId}, ${f.playerId}, 'booking', 'badminton', ${status}, ${startTime}, ${endTime}, ${amount}) RETURNING id`;
  if (refund > 0) {
    await sql`INSERT INTO wallet_transactions (wallet_id, booking_id, type, amount_paise, idempotency_key)
      VALUES ((SELECT id FROM wallets WHERE profile_id = ${f.playerId}), ${row!.id}, 'refund', ${refund}, ${`refund:${row!.id}`})`;
  }
}

beforeAll(async () => {
  await runMigrations(databaseUrl);
  f = await createFixtures(sql);
  [ana, ben] = await Promise.all([createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${ana.id}, 'court_owner', 'Ana'), (${ben.id}, 'court_owner', 'Ben')`;
  await sql`UPDATE facilities SET owner_id = ${ana.id} WHERE id = (SELECT facility_id FROM courts WHERE id = ${f.courtId})`;

  benFacility = randomUUID();
  benCourt = randomUUID();
  await sql`INSERT INTO facilities (id, owner_id, name, address, location, verification_status) VALUES (${benFacility}, ${ben.id}, 'Ben', 'Road', ST_SetSRID(ST_MakePoint(77.6, 12.9), 4326)::geography, 'verified')`;
  await sql`INSERT INTO courts (id, facility_id, name) VALUES (${benCourt}, ${benFacility}, 'Ben court')`;
  await sql`INSERT INTO operating_hours (court_id, weekday, opens_at, closes_at, slot_minutes) SELECT ${benCourt}::uuid, d, '06:00', '22:00', 60 FROM generate_series(0, 6) AS d`;

  await addBooking(D, 10, 'confirmed', 40_000);
  await addBooking(D, 11, 'completed', 40_000);
  await addBooking(D + 1, 10, 'cancelled', 40_000, 20_000);
  await addBooking(D + 1, 11, 'rejected', 40_000, 40_000);
  await addBooking(D + 1, 12, 'pending', 40_000);
  await addBooking(D + 5, 10, 'confirmed', 40_000);
  await addBooking(D, 10, 'confirmed', 99_999, 0, benCourt);
  const block = { start: slot(D, 14).startTime, end: slot(D, 15).endTime };
  await sql`INSERT INTO bookings (court_id, profile_id, kind, status, start_time, end_time) VALUES (${f.courtId}, ${ana.id}, 'maintenance', 'confirmed', ${block.start}, ${block.end})`;
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  await sql`DELETE FROM wallet_transactions WHERE booking_id IN (SELECT id FROM bookings WHERE court_id IN (${f.courtId}, ${benCourt}))`;
  await sql`DELETE FROM bookings WHERE court_id = ${benCourt}`;
  await sql`DELETE FROM operating_hours WHERE court_id = ${benCourt}`;
  await sql`DELETE FROM courts WHERE id = ${benCourt}`;
  await sql`DELETE FROM facilities WHERE id = ${benFacility}`;
  await f.cleanup();
  await sql`DELETE FROM profiles WHERE id IN (${ana.id}, ${ben.id})`;
  await sql.end();
  await Promise.all([ana.remove(), ben.remove()]);
});

// `get(q)` is Ana. `get(q, token)` is that user. `get(q, null)` has no login.
const get = async (query: string, token: string | null = ana.token) => {
  const res = await api(url, token ?? undefined).get(`/owner/analytics${query}`);
  return { status: res.status, body: await res.json() };
};
const range = (from: number, to: number, extra = '') => `?from=${dateOf(from)}&to=${dateOf(to)}${extra}`;

describe('GET /v1/owner/analytics', () => {
  it('matches the numbers worked out by hand', async () => {
    const { status, body } = await get(range(D, D + 1));
    expect(status).toBe(200);
    expect(body).toEqual({
      from: dateOf(D),
      to: dateOf(D + 1),
      courts: 1,
      revenuePaise: 100_000,
      bookedCount: 2,
      bookedHours: 2,
      sellableHours: 30,
      occupancy: 0.0667,
    });
  });

  it('includes both end days, so one day is from = to', async () => {
    const first = (await get(range(D, D))).body;
    expect(first).toMatchObject({ revenuePaise: 80_000, bookedCount: 2, bookedHours: 2, sellableHours: 14, occupancy: 0.1429 });
    const second = (await get(range(D + 1, D + 1))).body;
    expect(second).toMatchObject({ revenuePaise: 20_000, bookedCount: 0, sellableHours: 16, occupancy: 0 });
    // The two days add up to the two-day range.
    expect(first.revenuePaise + second.revenuePaise).toBe(100_000);
  });

  it('can be narrowed to one court, and a wider range picks up later bookings', async () => {
    expect((await get(range(D, D + 1, `&courtId=${f.courtId}`))).body.revenuePaise).toBe(100_000);
    expect((await get(range(D, D + 5))).body).toMatchObject({ revenuePaise: 140_000, bookedCount: 3 });
  });

  it("never mixes in another owner's courts, and gives them their own numbers", async () => {
    expect((await get(range(D, D + 1), ben.token)).body).toMatchObject({ courts: 1, revenuePaise: 99_999, bookedCount: 1, sellableHours: 32 });
    // Ana asking for Ben's court gets an empty answer, not his figures.
    const foreign = await get(range(D, D + 1, `&courtId=${benCourt}`));
    expect(foreign.status).toBe(200);
    expect(foreign.body).toMatchObject({ courts: 0, revenuePaise: 0, bookedCount: 0, sellableHours: 0, occupancy: null });
  });

  it('gives zero revenue and zero occupancy for a quiet range, and null when nothing could be sold', async () => {
    expect((await get(range(D + 20, D + 21))).body).toMatchObject({ revenuePaise: 0, bookedCount: 0, occupancy: 0, sellableHours: 32 });
    await sql`DELETE FROM operating_hours WHERE court_id = ${benCourt}`;
    try {
      expect((await get(range(D, D + 1), ben.token)).body).toMatchObject({ sellableHours: 0, occupancy: null, revenuePaise: 99_999 });
    } finally {
      await sql`INSERT INTO operating_hours (court_id, weekday, opens_at, closes_at, slot_minutes) SELECT ${benCourt}::uuid, d, '06:00', '22:00', 60 FROM generate_series(0, 6) AS d`;
    }
  });

  it('rejects a missing, malformed, reversed or too long range', async () => {
    expect((await get('')).status).toBe(400);
    expect((await get(`?from=${dateOf(D)}`)).status).toBe(400);
    expect((await get('?from=yesterday&to=today')).status).toBe(400);
    expect((await get(range(D + 1, D))).status).toBe(400);
    expect((await get(`?from=2030-01-01&to=2031-12-31`)).status).toBe(400);
    expect((await get(`${range(D, D)}&courtId=nope`)).status).toBe(400);
    expect((await get('?from=2030-01-01&to=2030-12-31')).status).toBe(200);
  });

  it('is for logged-in owners only', async () => {
    expect((await get(range(D, D), f.playerToken)).status).toBe(403);
    expect((await get(range(D, D), null)).status).toBe(401);
  });
});
