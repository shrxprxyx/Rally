import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createFixtures } from './db-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// DIS-1 and DIS-2: nearby courts. Test courts sit far from every seeded court (origin is in Norway),
// so they always come first, and the other courts in the database cannot disturb the order.
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let f: Awaited<ReturnType<typeof createFixtures>>;
const facilityIds: string[] = [];
const courtIds: string[] = [];
const LAT = 60;
const LNG = 10;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  f = await createFixtures(sql);
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await sql`DELETE FROM bookings WHERE court_id = ANY(${courtIds})`;
  await sql`DELETE FROM price_rules WHERE court_id = ANY(${courtIds})`;
  await sql`DELETE FROM operating_hours WHERE court_id = ANY(${courtIds})`;
  await sql`DELETE FROM court_sports WHERE court_id = ANY(${courtIds})`;
  await sql`DELETE FROM court_images WHERE court_id = ANY(${courtIds})`;
  await sql`DELETE FROM courts WHERE id = ANY(${courtIds})`;
  await sql`DELETE FROM facilities WHERE id = ANY(${facilityIds})`;
  await app.close();
  await f.cleanup();
  await sql.end();
});

// A court `dLat` degrees north of the origin (0.01 degrees is about 1.1 km), open 06:00-22:00 in 60-minute slots.
async function addCourt(name: string, dLat: number, opts: { sports?: string[]; price?: number; verified?: boolean } = {}) {
  const { sports = ['badminton'], price = 40_000, verified = true } = opts;
  const facilityId = randomUUID();
  const courtId = randomUUID();
  facilityIds.push(facilityId);
  courtIds.push(courtId);
  await sql`INSERT INTO facilities (id, owner_id, name, address, location, verification_status)
            VALUES (${facilityId}, ${f.ownerId}, ${name}, 'Test', ST_SetSRID(ST_MakePoint(${LNG}, ${LAT + dLat}), 4326)::geography, ${verified ? 'verified' : 'pending'})`;
  await sql`INSERT INTO courts (id, facility_id, name) VALUES (${courtId}, ${facilityId}, ${name})`;
  for (const sport of sports) {
    await sql`INSERT INTO court_sports (court_id, sport) VALUES (${courtId}, ${sport})`;
    await sql`INSERT INTO price_rules (court_id, sport, weekday, start_time, end_time, price_paise)
              SELECT ${courtId}::uuid, ${sport}, d, '06:00', '22:00', ${price} FROM generate_series(0, 6) AS d`;
  }
  await sql`INSERT INTO operating_hours (court_id, weekday, opens_at, closes_at, slot_minutes)
            SELECT ${courtId}::uuid, d, '06:00', '22:00', 60 FROM generate_series(0, 6) AS d`;
  return courtId;
}

type Item = { id: string; name: string; distanceKm: number; fromPaise: number | null; rating: null; sports: string[] };
const list = async (query: Record<string, string | number> = {}) => {
  const qs = new URLSearchParams({ lat: String(LAT), lng: String(LNG), ...Object.fromEntries(Object.entries(query).map(([k, v]) => [k, String(v)])) });
  const res = await api(url, f.playerToken).get(`/courts?${qs}`);
  return { status: res.status, body: await res.json() };
};
// The ids of my test courts in the order the API returned them.
const mine = (body: { items: Item[] }) => body.items.map((i) => i.id).filter((id) => courtIds.includes(id));
const dateOf = (day: number) => new Date(Date.parse(slot(day, 12).startTime) + 330 * 60_000).toISOString().slice(0, 10);

describe('GET /v1/courts', () => {
  it('sorts courts by straight-line distance and rounds the distance', async () => {
    const far = await addCourt('Far', 0.05);
    const near = await addCourt('Near', 0.01);
    const mid = await addCourt('Mid', 0.02);
    const { status, body } = await list({ sport: 'badminton' });
    expect(status).toBe(200);
    expect(mine(body)).toEqual([near, mid, far]);
    const [first, second, third] = body.items as Item[];
    expect([first!.distanceKm, second!.distanceKm, third!.distanceKm]).toEqual([1.1, 2.2, 5.6]);
    expect(first).toMatchObject({ name: 'Near', sports: ['badminton'], fromPaise: 40_000, rating: null });
  });

  it('never returns the player location or an exact distance', async () => {
    const { body } = await list();
    expect(JSON.stringify(body)).not.toMatch(/distanceM|origin|"lat":60,/);
    for (const item of body.items as Item[]) expect(Number.isInteger(item.distanceKm * 10)).toBe(true);
  });

  it('shows only courts of verified facilities', async () => {
    const hidden = await addCourt('Hidden', 0.03, { verified: false });
    expect(mine((await list()).body)).not.toContain(hidden);
  });

  it('filters by sport', async () => {
    const tennis = await addCourt('Tennis only', 0.04, { sports: ['tennis'] });
    const both = await addCourt('Two sports', 0.041, { sports: ['tennis', 'badminton'] });
    const ids = mine((await list({ sport: 'tennis' })).body);
    expect(ids).toEqual([tennis, both]);
    expect(mine((await list({ sport: 'badminton' })).body)).not.toContain(tennis);
  });

  it('filters by price range, using the price of the chosen sport', async () => {
    const cheap = await addCourt('Cheap', 0.06, { price: 20_000 });
    const dear = await addCourt('Dear', 0.061, { price: 90_000 });
    expect(mine((await list({ minPricePaise: 15_000, maxPricePaise: 25_000 })).body)).toEqual([cheap]);
    expect(mine((await list({ minPricePaise: 80_000, maxPricePaise: 100_000 })).body)).toEqual([dear]);
    expect(mine((await list({ sport: 'tennis', maxPricePaise: 25_000 })).body)).not.toContain(cheap);
    const { body } = await list({ maxPricePaise: 25_000 });
    expect((body.items as Item[]).find((i) => i.id === cheap)!.fromPaise).toBe(20_000);
  });

  it('filters by a free slot at a date and time', async () => {
    const free = await addCourt('Free', 0.07);
    const booked = await addCourt('Booked', 0.071);
    const blocked = await addCourt('Blocked', 0.072);
    const { startTime, endTime } = slot(20, 10);
    await sql`INSERT INTO bookings (court_id, profile_id, kind, status, sport, start_time, end_time, amount_paise) VALUES (${booked}, ${f.playerId}, 'booking', 'confirmed', 'badminton', ${startTime}, ${endTime}, 0)`;
    await sql`INSERT INTO bookings (court_id, profile_id, kind, status, start_time, end_time) VALUES (${blocked}, ${f.ownerId}, 'maintenance', 'confirmed', ${startTime}, ${endTime})`;
    const at = (time: string, day = 20) => list({ date: dateOf(day), time });

    expect(mine((await at('10:00')).body)).not.toContain(booked);
    expect(mine((await at('10:00')).body)).not.toContain(blocked);
    expect(mine((await at('10:00')).body)).toContain(free);
    // The slot next door is free for everyone, since back-to-back slots do not overlap.
    expect(mine((await at('11:00')).body)).toEqual(expect.arrayContaining([free, booked, blocked]));
    // Not the start of a slot, outside opening hours, or already past: nothing is offered.
    expect(mine((await at('10:30')).body)).not.toContain(free);
    expect(mine((await at('22:00')).body)).not.toContain(free);
    expect(mine((await at('05:00')).body)).not.toContain(free);
    expect(mine((await list({ date: '2020-01-01', time: '10:00' })).body)).not.toContain(free);
  });

  it('accepts a rating filter and, with no reviews yet, still returns unrated courts', async () => {
    const court = await addCourt('Unrated', 0.08);
    const { status, body } = await list({ minRating: 4 });
    expect(status).toBe(200);
    expect(mine(body)).toContain(court);
    expect((body.items as Item[]).every((i) => i.rating === null)).toBe(true);
  });

  it('paginates without repeating or skipping a court', async () => {
    const start = courtIds.length;
    for (let i = 0; i < 25; i++) await addCourt(`Page ${i}`, 0.2 + i * 0.001, { sports: ['pickleball'] });
    const created = courtIds.slice(start);

    const seen: string[] = [];
    for (const offset of [0, 10, 20, 30]) {
      const { body } = await list({ sport: 'pickleball', limit: 10, offset });
      expect(body).toMatchObject({ limit: 10, offset });
      seen.push(...(body.items as Item[]).map((i) => i.id));
    }
    expect(seen.slice(0, 25)).toEqual(created);
    expect(new Set(seen).size).toBe(seen.length);
    expect(((await list({ sport: 'pickleball' })).body as { limit: number }).limit).toBe(20);
  });

  it('breaks distance ties by court id, so the order is the same on every call', async () => {
    const a = await addCourt('Tie A', 0.5, { sports: ['football'] });
    const b = await addCourt('Tie B', 0.5, { sports: ['football'] });
    const expected = [a, b].sort();
    expect(mine((await list({ sport: 'football' })).body)).toEqual(expected);
    expect(mine((await list({ sport: 'football' })).body)).toEqual(expected);
  });

  it('rejects bad input', async () => {
    const bad = async (q: string) => (await api(url, f.playerToken).get(`/courts?${q}`)).status;
    expect(await bad('')).toBe(400);
    expect(await bad('lat=60')).toBe(400);
    expect(await bad('lat=91&lng=10')).toBe(400);
    expect(await bad('lat=60&lng=10&sport=cricket')).toBe(400);
    expect(await bad('lat=60&lng=10&minPricePaise=500&maxPricePaise=100')).toBe(400);
    expect(await bad('lat=60&lng=10&date=2030-01-01')).toBe(400);
    expect(await bad('lat=60&lng=10&time=10:00')).toBe(400);
    expect(await bad('lat=60&lng=10&limit=1000')).toBe(400);
    expect(await bad('lat=60&lng=10&minRating=9')).toBe(400);
  });

  it('needs a login', async () => {
    expect((await api(url, undefined).get(`/courts?lat=${LAT}&lng=${LNG}`)).status).toBe(401);
  });

  it('orders through the spatial index', async () => {
    // The planner chooses by cost, so on a handful of rows it may legitimately skip any index. Check the case that matters:
    // a realistic number of facilities with real statistics, and no planner settings changed. Everything is rolled back.
    const rollback = new Error('rollback');
    const found: { plan: string; env: string } = { plan: '', env: '' };
    await sql
      .begin(async (tx) => {
        await tx`INSERT INTO facilities (owner_id, name, address, location, verification_status)
                 SELECT ${f.ownerId}, 'Bulk ' || n, 'Bulk', ST_SetSRID(ST_MakePoint(-170 + (n % 300) * 0.5, -80 + (n % 160)), 4326)::geography, 'verified'
                   FROM generate_series(1, 5000) AS n`;
        await tx`INSERT INTO courts (facility_id, name) SELECT id, 'Bulk court' FROM facilities WHERE name LIKE 'Bulk %'`;
        await tx`ANALYZE facilities`;
        await tx`ANALYZE courts`;
        const rows = await tx`EXPLAIN SELECT c.id FROM courts c JOIN facilities f ON f.id = c.facility_id
          WHERE f.verification_status = 'verified'
          ORDER BY f.location <-> ST_SetSRID(ST_MakePoint(${LNG}, ${LAT}), 4326)::geography, c.id LIMIT 20`;
        found.plan = rows.map((r) => r['QUERY PLAN']).join('\n');
        const [info] = await tx`SELECT version() AS pg, postgis_full_version() AS gis,
          (SELECT string_agg(indexdef || ' valid=' || i.indisvalid, '; ') FROM pg_indexes x JOIN pg_class c ON c.relname = x.indexname JOIN pg_index i ON i.indexrelid = c.oid
            WHERE x.tablename = 'facilities' AND x.indexname = 'facilities_location_gist') AS idx`;
        found.env = JSON.stringify(info);
        throw rollback;
      })
      .catch((error) => {
        if (error !== rollback) throw error;
      });
    // The index scans nearest-first ("Order By"); only ties are sorted by court id afterwards.
    expect(found.plan, `${found.plan}\n${found.env}`).toMatch(/Index Scan using facilities_location_gist on facilities[\s\S]*Order By:/);
  });
});
