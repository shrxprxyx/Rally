import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// OWN-7: an owner sees the bookings of their own courts, and nobody else's.
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let ana: Awaited<ReturnType<typeof createAuthUser>>;
let ben: Awaited<ReturnType<typeof createAuthUser>>;
let player: Awaited<ReturnType<typeof createAuthUser>>;
const facilityIds: string[] = [];
const courtIds: string[] = [];
const [court1, court2, benCourt] = [randomUUID(), randomUUID(), randomUUID()];
const ids: Record<string, string> = {};

async function addBooking(key: string, courtId: string, status: string, day: number, hour: number, amount = 40_000) {
  const { startTime, endTime } = slot(day, hour);
  const [row] = await sql`INSERT INTO bookings (court_id, profile_id, kind, sport, status, start_time, end_time, amount_paise)
                          VALUES (${courtId}, ${player.id}, 'booking', 'badminton', ${status}, ${startTime}, ${endTime}, ${amount}) RETURNING id`;
  ids[key] = row!.id;
}

beforeAll(async () => {
  await runMigrations(databaseUrl);
  [ana, ben, player] = await Promise.all([createAuthUser(), createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${ana.id}, 'court_owner', 'Ana'), (${ben.id}, 'court_owner', 'Ben'), (${player.id}, 'player', 'Pat Player')`;
  for (const [owner, courts] of [[ana.id, [court1, court2]], [ben.id, [benCourt]]] as const) {
    const facilityId = randomUUID();
    facilityIds.push(facilityId);
    await sql`INSERT INTO facilities (id, owner_id, name, address, location, verification_status)
              VALUES (${facilityId}, ${owner}, 'Hub', 'Road', ST_SetSRID(ST_MakePoint(77.6, 12.9), 4326)::geography, 'verified')`;
    for (const courtId of courts) {
      courtIds.push(courtId);
      await sql`INSERT INTO courts (id, facility_id, name) VALUES (${courtId}, ${facilityId}, ${`Court ${courtIds.length}`})`;
    }
  }
  await addBooking('a1', court1, 'confirmed', 1, 10);
  await addBooking('a2', court1, 'pending', 1, 11);
  await addBooking('a3', court1, 'cancelled', 2, 10);
  await addBooking('a4', court1, 'confirmed', 3, 10);
  await addBooking('a5', court2, 'confirmed', 1, 10);
  await addBooking('b1', benCourt, 'confirmed', 1, 10);
  // A maintenance block is not a booking.
  const block = slot(4, 10);
  await sql`INSERT INTO bookings (court_id, profile_id, kind, status, start_time, end_time) VALUES (${court1}, ${ana.id}, 'maintenance', 'confirmed', ${block.startTime}, ${block.endTime})`;
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  await sql`DELETE FROM bookings WHERE court_id = ANY(${courtIds})`;
  await sql`DELETE FROM courts WHERE id = ANY(${courtIds})`;
  await sql`DELETE FROM facilities WHERE id = ANY(${facilityIds})`;
  await sql`DELETE FROM profiles WHERE id IN (${ana.id}, ${ben.id}, ${player.id})`;
  await sql.end();
  await Promise.all([ana.remove(), ben.remove(), player.remove()]);
});

type Item = { id: string; courtId: string; status: string; startTime: string; player: { name: string } };
const list = async (query = '', token = ana.token) => {
  const res = await api(url, token).get(`/owner/bookings${query}`);
  return { status: res.status, body: await res.json() };
};
const idsOf = (body: { items: Item[] }) => body.items.map((i) => i.id);
const dateOf = (day: number) => new Date(Date.parse(slot(day, 12).startTime) + 330 * 60_000).toISOString().slice(0, 10);

describe('GET /v1/owner/bookings', () => {
  it("lists only the owner's own bookings, newest start first, without maintenance blocks", async () => {
    const { status, body } = await list();
    expect(status).toBe(200);
    expect(new Set(idsOf(body))).toEqual(new Set([ids.a1, ids.a2, ids.a3, ids.a4, ids.a5]));
    expect(idsOf(body)[0]).toBe(ids.a4);
    const starts = (body.items as Item[]).map((i) => i.startTime);
    expect(starts).toEqual([...starts].sort().reverse());
    expect(body).toMatchObject({ limit: 20, offset: 0 });
  });

  it('shows the player by name only, with the court, sport and amount', async () => {
    const { body } = await list(`?courtId=${court2}`);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({ id: ids.a5, courtId: court2, courtName: 'Court 2', sport: 'badminton', amountPaise: 40_000, player: { name: 'Pat Player' } });
    expect(body.items[0]).not.toHaveProperty('profileId');
    expect(Object.keys(body.items[0].player)).toEqual(['name']);
  });

  it('filters by court, status and date, and by all three together', async () => {
    expect(idsOf((await list(`?courtId=${court1}`)).body)).toHaveLength(4);
    expect(idsOf((await list('?status=confirmed')).body).sort()).toEqual([ids.a1, ids.a4, ids.a5].sort());
    expect(idsOf((await list(`?date=${dateOf(1)}`)).body).sort()).toEqual([ids.a1, ids.a2, ids.a5].sort());
    expect(idsOf((await list(`?date=${dateOf(1)}&status=confirmed&courtId=${court1}`)).body)).toEqual([ids.a1]);
    expect((await list(`?date=${dateOf(9)}`)).body.items).toEqual([]);
  });

  it("returns nothing for another owner's court, and never leaks their bookings", async () => {
    expect((await list(`?courtId=${benCourt}`)).body.items).toEqual([]);
    const ours = await list('', ben.token);
    expect(idsOf(ours.body)).toEqual([ids.b1]);
  });

  it('paginates without repeating a booking', async () => {
    const first = await list('?limit=2&offset=0');
    const second = await list('?limit=2&offset=2');
    const third = await list('?limit=2&offset=4');
    const all = [...idsOf(first.body), ...idsOf(second.body), ...idsOf(third.body)];
    expect(all).toHaveLength(5);
    expect(new Set(all).size).toBe(5);
  });

  it('rejects bad filters', async () => {
    expect((await list('?status=nope')).status).toBe(400);
    expect((await list('?courtId=nope')).status).toBe(400);
    expect((await list('?date=tomorrow')).status).toBe(400);
    expect((await list('?limit=1000')).status).toBe(400);
  });

  it('is for owners who are logged in', async () => {
    expect((await list('', player.token)).status).toBe(403);
    expect((await api(url, undefined).get('/owner/bookings')).status).toBe(401);
  });
});
