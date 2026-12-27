import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let owner: Awaited<ReturnType<typeof createAuthUser>>;
let player: Awaited<ReturnType<typeof createAuthUser>>;
let facilityId: string;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  [owner, player] = await Promise.all([createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${owner.id}, 'court_owner', 'Owner'), (${player.id}, 'player', 'Player')`;
  ({ app, url } = await startApp());
  // The facility stays `pending`: owners can set up courts before it is verified.
  const created = await mine().post('/owner/facilities', { name: 'Hub', address: 'Main Road', location: { lat: 12.9, lng: 77.6 } });
  facilityId = (await created.json()).id;
});

afterAll(async () => {
  await app.close();
  const ids = sql`SELECT id FROM courts WHERE facility_id = ${facilityId}`;
  await sql`DELETE FROM wallet_transactions WHERE wallet_id IN (SELECT id FROM wallets WHERE profile_id = ${player.id})`;
  await sql`DELETE FROM bookings WHERE court_id IN (${ids})`;
  await sql`DELETE FROM wallets WHERE profile_id = ${player.id}`;
  await sql`DELETE FROM idempotency_keys WHERE profile_id = ${player.id}`;
  await sql`DELETE FROM price_rules WHERE court_id IN (${ids})`;
  await sql`DELETE FROM operating_hours WHERE court_id IN (${ids})`;
  await sql`DELETE FROM court_sports WHERE court_id IN (${ids})`;
  await sql`DELETE FROM courts WHERE facility_id = ${facilityId}`;
  await sql`DELETE FROM facilities WHERE id = ${facilityId}`;
  await sql`DELETE FROM profiles WHERE id IN (${owner.id}, ${player.id})`;
  await Promise.all([owner.remove(), player.remove()]);
  await sql.end();
});

const mine = () => api(url, owner.token);
const newCourt = async (extra: object = {}) =>
  (await (await mine().post(`/owner/facilities/${facilityId}/courts`, { name: 'Court 1', sports: ['badminton'], ...extra })).json()) as { id: string };
const week = (opensAt = '06:00', closesAt = '22:00', slotMinutes = 60) =>
  Array.from({ length: 7 }, (_, weekday) => ({ weekday, opensAt, closesAt, slotMinutes }));

describe('POST /v1/owner/facilities/:id/courts', () => {
  it('adds a court with its sports, even while the facility is pending', async () => {
    const res = await mine().post(`/owner/facilities/${facilityId}/courts`, { name: 'Court A', description: 'Wooden floor', sports: ['badminton', 'tennis'] });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      facilityId,
      name: 'Court A',
      description: 'Wooden floor',
      requiresApproval: false,
      sports: ['badminton', 'tennis'],
      hours: [],
    });
  });

  it.each([
    ['no sports', { sports: [] }],
    ['a missing sports list', { sports: undefined }],
    ['an unknown sport', { sports: ['curling'] }],
    ['the same sport twice', { sports: ['tennis', 'tennis'] }],
    ['a blank name', { name: ' ' }],
  ])('returns 400 for %s', async (_label, change) => {
    expect((await mine().post(`/owner/facilities/${facilityId}/courts`, { name: 'X', sports: ['tennis'], ...change })).status).toBe(400);
  });
});

describe('PATCH /v1/owner/courts/:id', () => {
  it('changes only the fields that are sent, and replaces the sports list', async () => {
    const { id } = await newCourt({ sports: ['badminton', 'tennis'] });
    const renamed = await (await mine().patch(`/owner/courts/${id}`, { name: 'Renamed' })).json();
    expect(renamed).toMatchObject({ name: 'Renamed', sports: ['badminton', 'tennis'] });

    const resported = await (await mine().patch(`/owner/courts/${id}`, { sports: ['football'] })).json();
    expect(resported).toMatchObject({ name: 'Renamed', sports: ['football'] });
  });

  it('switches approval mode on and off, and a new court starts with it off', async () => {
    const { id } = await newCourt();
    expect((await (await mine().get(`/owner/facilities/${facilityId}/courts`)).json()).items.find((c: { id: string }) => c.id === id).requiresApproval).toBe(false);
    expect(await (await mine().patch(`/owner/courts/${id}`, { requiresApproval: true })).json()).toMatchObject({ requiresApproval: true });
    expect(await (await mine().patch(`/owner/courts/${id}`, { requiresApproval: false })).json()).toMatchObject({ requiresApproval: false });
  });

  it.each([
    ['an empty body', {}],
    ['an approval flag that is not a boolean', { requiresApproval: 'yes' }],
    ['no sports', { sports: [] }],
    ['a facility id', { facilityId: '00000000-0000-4000-8000-000000000001' }],
  ])('returns 400 for %s', async (_label, body) => {
    const { id } = await newCourt();
    expect((await mine().patch(`/owner/courts/${id}`, body)).status).toBe(400);
  });
});

describe('PUT /v1/owner/courts/:id/hours', () => {
  it('sets the week, with the slot length, as HH:MM', async () => {
    const { id } = await newCourt();
    const res = await mine().put(`/owner/courts/${id}/hours`, { hours: week('06:00', '22:00', 60) });
    expect(res.status).toBe(200);
    const court = await res.json();
    expect(court.hours).toHaveLength(7);
    expect(court.hours[1]).toEqual({ weekday: 1, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 });
  });

  it('replaces what was there, and an empty list closes the court', async () => {
    const { id } = await newCourt();
    await mine().put(`/owner/courts/${id}/hours`, { hours: week() });
    const weekdaysOnly = await (await mine().put(`/owner/courts/${id}/hours`, { hours: week('08:00', '20:00', 30).slice(1, 6) })).json();
    expect(weekdaysOnly.hours.map((h: { weekday: number }) => h.weekday)).toEqual([1, 2, 3, 4, 5]);
    expect(weekdaysOnly.hours[0]).toMatchObject({ opensAt: '08:00', slotMinutes: 30 });

    expect((await (await mine().put(`/owner/courts/${id}/hours`, { hours: [] })).json()).hours).toEqual([]);
  });

  it.each([
    ['the same weekday twice', [{ weekday: 1, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 }, { weekday: 1, opensAt: '07:00', closesAt: '21:00', slotMinutes: 60 }]],
    ['opening after closing', [{ weekday: 1, opensAt: '22:00', closesAt: '06:00', slotMinutes: 60 }]],
    ['a window shorter than one slot', [{ weekday: 1, opensAt: '06:00', closesAt: '06:30', slotMinutes: 60 }]],
    ['a slot length under 15 minutes', [{ weekday: 1, opensAt: '06:00', closesAt: '22:00', slotMinutes: 10 }]],
    ['a time that is not on the clock', [{ weekday: 1, opensAt: '25:00', closesAt: '26:00', slotMinutes: 60 }]],
    ['a weekday above 6', [{ weekday: 7, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 }]],
  ])('returns 400 for %s', async (_label, hours) => {
    const { id } = await newCourt();
    await mine().put(`/owner/courts/${id}/hours`, { hours: week() });
    expect((await mine().put(`/owner/courts/${id}/hours`, { hours })).status).toBe(400);
    // A rejected request leaves the old week in place.
    expect((await (await mine().get(`/owner/facilities/${facilityId}/courts`)).json()).items.find((c: { id: string }) => c.id === id).hours).toHaveLength(7);
  });
});

describe('GET /v1/owner/facilities/:id/courts', () => {
  it('lists the facility’s courts with their sports and hours', async () => {
    const { id } = await newCourt({ name: 'Listed', sports: ['pickleball'] });
    await mine().put(`/owner/courts/${id}/hours`, { hours: week('07:00', '21:00', 45).slice(0, 2) });

    const list = await (await mine().get(`/owner/facilities/${facilityId}/courts`)).json();
    expect(list.items.find((c: { id: string }) => c.id === id)).toMatchObject({
      name: 'Listed',
      sports: ['pickleball'],
      hours: [
        { weekday: 0, opensAt: '07:00', closesAt: '21:00', slotMinutes: 45 },
        { weekday: 1, opensAt: '07:00', closesAt: '21:00', slotMinutes: 45 },
      ],
    });
  });

  it('is paginated, 20 by default (NFR-11), and pages do not overlap', async () => {
    for (let i = 0; i < 3; i++) await newCourt({ name: `Paged ${i}` });
    const ids = (page: { items: { id: string }[] }) => page.items.map((c) => c.id);

    const first = await (await mine().get(`/owner/facilities/${facilityId}/courts?limit=2`)).json();
    const second = await (await mine().get(`/owner/facilities/${facilityId}/courts?limit=2&offset=2`)).json();
    expect(first).toMatchObject({ limit: 2, offset: 0 });
    expect(first.items).toHaveLength(2);
    expect(second).toMatchObject({ limit: 2, offset: 2 });
    expect(ids(first).filter((id) => ids(second).includes(id))).toEqual([]);

    expect((await (await mine().get(`/owner/facilities/${facilityId}/courts`)).json()).limit).toBe(20);
    expect((await mine().get(`/owner/facilities/${facilityId}/courts?limit=101`)).status).toBe(400);
  });
});

describe('a court set up through the API', () => {
  it('can be booked once the facility is verified and has a price', async () => {
    const { id } = await newCourt({ name: 'Bookable', sports: ['badminton'] });
    await mine().put(`/owner/courts/${id}/hours`, { hours: week() });
    await sql`INSERT INTO price_rules (court_id, sport, weekday, start_time, end_time, price_paise) SELECT ${id}::uuid, 'badminton', d, '06:00', '22:00', 30000 FROM generate_series(0, 6) AS d`;
    const asPlayer = api(url, player.token);
    await asPlayer.post('/me/wallet/top-up', { amountPaise: 100_000 });
    const booking = { courtId: id, sport: 'badminton', ...slot(14, 10) };

    // Pending facility: invisible to players, so the court cannot be booked.
    expect((await asPlayer.post('/bookings', booking)).status).toBe(404);

    await sql`UPDATE facilities SET verification_status = 'verified' WHERE id = ${facilityId}`;
    const res = await asPlayer.post('/bookings', booking);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ courtId: id, status: 'confirmed', amountPaise: 30000 });
  });
});
