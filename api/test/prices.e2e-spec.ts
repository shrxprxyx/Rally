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
  await sql`INSERT INTO profiles (id, role, name) VALUES (${owner.id}, 'court_owner', 'Price Owner'), (${player.id}, 'player', 'Price Player')`;
  ({ app, url } = await startApp());
  facilityId = (await (await mine().post('/owner/facilities', { name: 'Price Hub', address: 'Main Road', location: { lat: 12.9, lng: 77.6 } })).json()).id;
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
const newCourt = async (sports: string[] = ['badminton', 'tennis']) =>
  (await (await mine().post(`/owner/facilities/${facilityId}/courts`, { name: 'Court', sports })).json()) as { id: string };
const rule = (over: object = {}) => ({ sport: 'badminton', weekday: 1, startTime: '06:00', endTime: '12:00', pricePaise: 30_000, ...over });
const putPrices = (courtId: string, prices: object[]) => mine().put(`/owner/courts/${courtId}/prices`, { prices });
const savedPrices = async (courtId: string) => (await sql`SELECT count(*)::int AS n FROM price_rules WHERE court_id = ${courtId}`)[0]!.n as number;

describe('PUT /v1/owner/courts/:id/prices', () => {
  it('sets prices by sport, weekday and time range, returned as HH:MM', async () => {
    const { id } = await newCourt();
    const res = await putPrices(id, [rule(), rule({ startTime: '12:00', endTime: '22:00', pricePaise: 50_000 })]);
    expect(res.status).toBe(200);
    expect((await res.json()).prices).toEqual([rule(), rule({ startTime: '12:00', endTime: '22:00', pricePaise: 50_000 })]);
  });

  it('replaces the old prices, and an empty list removes them all', async () => {
    const { id } = await newCourt();
    await putPrices(id, [rule(), rule({ weekday: 2 })]);
    expect((await (await putPrices(id, [rule({ pricePaise: 99_000 })])).json()).prices).toEqual([rule({ pricePaise: 99_000 })]);
    expect((await (await putPrices(id, [])).json()).prices).toEqual([]);
  });

  it('shows the prices when the owner lists the facility’s courts', async () => {
    const { id } = await newCourt();
    await putPrices(id, [rule({ pricePaise: 12_345 })]);
    const list = await (await mine().get(`/owner/facilities/${facilityId}/courts`)).json();
    expect(list.items.find((c: { id: string }) => c.id === id).prices).toEqual([rule({ pricePaise: 12_345 })]);
  });

  describe('overlaps', () => {
    it.each([
      ['partly overlapping ranges', [rule({ startTime: '06:00', endTime: '12:00' }), rule({ startTime: '11:00', endTime: '14:00' })]],
      ['a range inside another', [rule({ startTime: '06:00', endTime: '22:00' }), rule({ startTime: '10:00', endTime: '11:00' })]],
      ['the same range twice', [rule(), rule({ pricePaise: 1 })]],
      ['overlapping ranges listed out of order', [rule({ startTime: '12:00', endTime: '18:00' }), rule({ startTime: '06:00', endTime: '13:00' })]],
    ])('returns 400 for %s, and keeps the old prices', async (_label, prices) => {
      const { id } = await newCourt();
      await putPrices(id, [rule({ pricePaise: 7_000 })]);
      expect((await putPrices(id, prices)).status).toBe(400);
      expect(await savedPrices(id)).toBe(1);
    });

    it('allows ranges that only touch, since a range ends where the next begins', async () => {
      const { id } = await newCourt();
      expect((await putPrices(id, [rule({ startTime: '06:00', endTime: '12:00' }), rule({ startTime: '12:00', endTime: '22:00' })])).status).toBe(200);
    });

    it('allows the same range for another sport or another weekday', async () => {
      const { id } = await newCourt();
      expect((await putPrices(id, [rule(), rule({ sport: 'tennis' }), rule({ weekday: 2 })])).status).toBe(200);
    });
  });

  it('returns 422 for a sport the court does not offer, and keeps the old prices', async () => {
    const { id } = await newCourt(['badminton']);
    await putPrices(id, [rule()]);
    const res = await putPrices(id, [rule(), rule({ sport: 'football' })]);
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'SPORT_NOT_OFFERED' });
    expect(await savedPrices(id)).toBe(1);
  });

  it.each([
    ['a range that ends before it starts', rule({ startTime: '12:00', endTime: '06:00' })],
    ['an empty range', rule({ startTime: '12:00', endTime: '12:00' })],
    ['a negative price', rule({ pricePaise: -1 })],
    ['a price with a fraction of a paisa', rule({ pricePaise: 100.5 })],
    ['a price above the limit', rule({ pricePaise: 10_000_001 })],
    ['a time that is not on the clock', rule({ startTime: '6am' })],
    ['an unknown sport', rule({ sport: 'curling' })],
  ])('returns 400 for %s', async (_label, bad) => {
    const { id } = await newCourt();
    expect((await putPrices(id, [bad])).status).toBe(400);
  });

  it('allows a free slot', async () => {
    const { id } = await newCourt();
    expect((await (await putPrices(id, [rule({ pricePaise: 0 })])).json()).prices[0].pricePaise).toBe(0);
  });
});

describe('bookings use the owner’s prices', () => {
  it('charges the price of the band the slot starts in, and refuses a slot with no price', async () => {
    const { id } = await newCourt(['badminton']);
    const everyDay = (over: object) => Array.from({ length: 7 }, (_, weekday) => rule({ weekday, ...over }));
    await mine().put(`/owner/courts/${id}/hours`, { hours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 })) });
    await putPrices(id, [...everyDay({ startTime: '06:00', endTime: '12:00', pricePaise: 30_000 }), ...everyDay({ startTime: '12:00', endTime: '22:00', pricePaise: 50_000 })]);
    await sql`UPDATE facilities SET verification_status = 'verified' WHERE id = ${facilityId}`;
    const asPlayer = api(url, player.token);
    await asPlayer.post('/me/wallet/top-up', { amountPaise: 500_000 });
    const book = (day: number, hour: number) => asPlayer.post('/bookings', { courtId: id, sport: 'badminton', ...slot(day, hour) });

    expect((await (await book(15, 11)).json()).amountPaise).toBe(30_000); // last slot of the first band
    expect((await (await book(15, 12)).json()).amountPaise).toBe(50_000); // first slot of the second band

    await putPrices(id, []);
    const res = await book(15, 13);
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'PRICE_NOT_SET' });
  });
});
