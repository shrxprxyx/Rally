import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// OWN-6: an owner blocks time for maintenance. The same exclusion constraint that stops double bookings stops overlaps.
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let owner: Awaited<ReturnType<typeof createAuthUser>>;
let player: Awaited<ReturnType<typeof createAuthUser>>;
let facilityId: string;
let courtId: string;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  [owner, player] = await Promise.all([createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${owner.id}, 'court_owner', 'Block Owner'), (${player.id}, 'player', 'Block Player')`;
  ({ app, url } = await startApp());

  facilityId = (await (await mine().post('/owner/facilities', { name: 'Block Hub', address: 'Main Road', location: { lat: 12.9, lng: 77.6 } })).json()).id;
  courtId = (await (await mine().post(`/owner/facilities/${facilityId}/courts`, { name: 'Court', sports: ['badminton'] })).json()).id;
  const days = Array.from({ length: 7 }, (_, weekday) => weekday);
  await mine().put(`/owner/courts/${courtId}/hours`, { hours: days.map((weekday) => ({ weekday, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 })) });
  await mine().put(`/owner/courts/${courtId}/prices`, { prices: days.map((weekday) => ({ sport: 'badminton', weekday, startTime: '06:00', endTime: '22:00', pricePaise: 10_000 })) });
  await sql`UPDATE facilities SET verification_status = 'verified' WHERE id = ${facilityId}`;
  await playing().post('/me/wallet/top-up', { amountPaise: 1_000_000 });
});

afterAll(async () => {
  await app.close();
  await sql`DELETE FROM wallet_transactions WHERE wallet_id IN (SELECT id FROM wallets WHERE profile_id = ${player.id})`;
  await sql`DELETE FROM bookings WHERE court_id = ${courtId}`;
  await sql`DELETE FROM wallets WHERE profile_id = ${player.id}`;
  await sql`DELETE FROM idempotency_keys WHERE profile_id = ${player.id}`;
  await sql`DELETE FROM price_rules WHERE court_id = ${courtId}`;
  await sql`DELETE FROM operating_hours WHERE court_id = ${courtId}`;
  await sql`DELETE FROM court_sports WHERE court_id = ${courtId}`;
  await sql`DELETE FROM courts WHERE id = ${courtId}`;
  await sql`DELETE FROM facilities WHERE id = ${facilityId}`;
  await sql`DELETE FROM profiles WHERE id IN (${owner.id}, ${player.id})`;
  await Promise.all([owner.remove(), player.remove()]);
  await sql.end();
});

const mine = () => api(url, owner.token);
const playing = () => api(url, player.token);
const block = (range: { startTime: string; endTime: string }) => mine().post(`/owner/courts/${courtId}/blocks`, range);
const remove = (blockId: string) => fetch(`${url}/v1/owner/courts/${courtId}/blocks/${blockId}`, { method: 'DELETE', headers: { authorization: `Bearer ${owner.token}` } });
const book = (range: { startTime: string; endTime: string }) => playing().post('/bookings', { courtId, sport: 'badminton', ...range });
// `hour:minute` on a day of January 2031, Asia/Kolkata.
const at = (day: number, hour: number, minute = 0) => new Date(Date.UTC(2031, 0, day, hour, minute) - 330 * 60_000).toISOString();
const rows = async (kind: string) => (await sql`SELECT count(*)::int AS n FROM bookings WHERE court_id = ${courtId} AND kind = ${kind}`)[0]!.n as number;
const balance = async () => (await sql`SELECT balance_paise::int AS b FROM wallets WHERE profile_id = ${player.id}`)[0]!.b as number;

describe('POST /v1/owner/courts/:id/blocks', () => {
  it('blocks a time range, as a maintenance row with no player, sport or price', async () => {
    const res = await block({ startTime: at(5, 10), endTime: at(5, 12) });
    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created).toMatchObject({ courtId, startTime: at(5, 10), endTime: at(5, 12) });

    const [row] = await sql`SELECT kind, status, profile_id, sport, amount_paise FROM bookings WHERE id = ${created.id}`;
    expect(row).toEqual({ kind: 'maintenance', status: 'confirmed', profile_id: owner.id, sport: null, amount_paise: 0 });
  });

  it('stops players booking inside the block, and charges them nothing', async () => {
    await block({ startTime: at(6, 10), endTime: at(6, 13) });
    const before = await balance();
    for (const hour of [10, 11, 12]) {
      const res = await book(slot(6, hour));
      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ code: 'SLOT_TAKEN' });
    }
    expect(await balance()).toBe(before);
  });

  it('leaves the slots right before and right after the block bookable', async () => {
    await block({ startTime: at(7, 10), endTime: at(7, 12) });
    expect((await book(slot(7, 9))).status).toBe(201);
    expect((await book(slot(7, 12))).status).toBe(201);
  });

  it('does not show up in anyone’s booking list', async () => {
    await block({ startTime: at(8, 10), endTime: at(8, 11) });
    expect((await (await mine().get('/bookings?limit=100')).json()).items).toEqual([]);
    const own = await (await playing().get('/bookings?limit=100')).json();
    expect(own.items.every((b: { status: string; sport: string }) => b.sport === 'badminton')).toBe(true);
  });
});

describe('a block that clashes', () => {
  it.each([
    ['a confirmed booking', 'confirmed'],
    ['a request waiting for approval', 'pending'],
  ])('returns 409 over %s, and cancels nobody', async (_label, status) => {
    const day = status === 'confirmed' ? 10 : 11;
    if (status === 'pending') await sql`UPDATE courts SET requires_approval = true WHERE id = ${courtId}`;
    const booked = await (await book(slot(day, 10))).json();
    await sql`UPDATE courts SET requires_approval = false WHERE id = ${courtId}`;
    const blocksBefore = await rows('maintenance');
    const balanceBefore = await balance();

    const res = await block({ startTime: at(day, 9), endTime: at(day, 12) });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'TIME_TAKEN' });

    expect(await rows('maintenance')).toBe(blocksBefore);
    expect(await balance()).toBe(balanceBefore);
    expect((await sql`SELECT status FROM bookings WHERE id = ${booked.id}`)[0]!.status).toBe(status);
  });

  it('is refused when it only touches the start or the end of a booking', async () => {
    await book(slot(12, 10));
    expect((await block({ startTime: at(12, 9, 30), endTime: at(12, 10, 30) })).status).toBe(409);
    expect((await block({ startTime: at(12, 10, 30), endTime: at(12, 11, 30) })).status).toBe(409);
  });

  it('is allowed right next to a booking', async () => {
    await book(slot(13, 10));
    expect((await block({ startTime: at(13, 11), endTime: at(13, 12) })).status).toBe(201);
    expect((await block({ startTime: at(13, 9), endTime: at(13, 10) })).status).toBe(201);
  });

  it('is allowed over a cancelled booking', async () => {
    const booked = await (await book(slot(14, 10))).json();
    await playing().post(`/bookings/${booked.id}/cancel`, {});
    expect((await block({ startTime: at(14, 10), endTime: at(14, 11) })).status).toBe(201);
  });

  it('returns 409 over another block, and allows one next to it', async () => {
    await block({ startTime: at(15, 10), endTime: at(15, 12) });
    expect((await block({ startTime: at(15, 11), endTime: at(15, 13) })).status).toBe(409);
    expect((await block({ startTime: at(15, 12), endTime: at(15, 13) })).status).toBe(201);
  });
});

describe('GET /v1/owner/courts/:id/blocks', () => {
  it('lists blocks that have not ended, soonest first, and nothing else', async () => {
    const later = await (await block({ startTime: at(23, 10), endTime: at(23, 11) })).json();
    const sooner = await (await block({ startTime: at(23, 8), endTime: at(23, 9) })).json();
    await book(slot(23, 14));
    await sql`INSERT INTO bookings (court_id, profile_id, kind, status, start_time, end_time) VALUES (${courtId}, ${owner.id}, 'maintenance', 'confirmed', '2020-01-01T04:30:00Z', '2020-01-01T05:30:00Z')`;

    const list = await (await mine().get(`/owner/courts/${courtId}/blocks?limit=100`)).json();
    const ids = list.items.map((b: { id: string }) => b.id);
    expect(ids.indexOf(sooner.id)).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf(sooner.id)).toBeLessThan(ids.indexOf(later.id));
    const starts = list.items.map((b: { startTime: string }) => b.startTime);
    expect(starts).toEqual([...starts].sort());
    expect(starts.every((s: string) => new Date(s) > new Date('2025-01-01'))).toBe(true);
    expect(list.items.length).toBe(await rows('maintenance') - 1); // every block except the one in the past
  });

  it('paginates', async () => {
    const page = await (await mine().get(`/owner/courts/${courtId}/blocks?limit=2&offset=1`)).json();
    expect(page).toMatchObject({ limit: 2, offset: 1 });
    expect(page.items).toHaveLength(2);
    expect((await mine().get(`/owner/courts/${courtId}/blocks?limit=0`)).status).toBe(400);
  });
});

describe('DELETE /v1/owner/courts/:id/blocks/:blockId', () => {
  it('removes the block and frees the time for players', async () => {
    const created = await (await block({ startTime: at(24, 10), endTime: at(24, 11) })).json();
    expect((await book(slot(24, 10))).status).toBe(409);

    const res = await remove(created.id);
    expect(res.status).toBe(204);
    expect((await sql`SELECT 1 FROM bookings WHERE id = ${created.id}`).length).toBe(0);
    expect((await book(slot(24, 10))).status).toBe(201);
  });

  it('returns 404 the second time', async () => {
    const created = await (await block({ startTime: at(25, 10), endTime: at(25, 11) })).json();
    expect((await remove(created.id)).status).toBe(204);
    expect((await remove(created.id)).status).toBe(404);
  });

  it('never deletes a player’s booking', async () => {
    const booked = await (await book(slot(26, 10))).json();
    expect((await remove(booked.id)).status).toBe(404);
    expect((await sql`SELECT status FROM bookings WHERE id = ${booked.id}`)[0]!.status).toBe('confirmed');
  });

  it('never deletes a block of another court, even the owner’s own', async () => {
    const other = await (await mine().post(`/owner/facilities/${facilityId}/courts`, { name: 'Other', sports: ['badminton'] })).json();
    const created = await (await block({ startTime: at(27, 10), endTime: at(27, 11) })).json();
    const res = await fetch(`${url}/v1/owner/courts/${other.id}/blocks/${created.id}`, { method: 'DELETE', headers: { authorization: `Bearer ${owner.token}` } });
    expect(res.status).toBe(404);
    expect((await sql`SELECT 1 FROM bookings WHERE id = ${created.id}`).length).toBe(1);
    await sql`DELETE FROM court_sports WHERE court_id = ${other.id}`;
    await sql`DELETE FROM courts WHERE id = ${other.id}`;
  });

  it('returns 400 for a malformed id', async () => {
    expect((await remove('not-a-uuid')).status).toBe(400);
  });
});

describe('invalid blocks', () => {
  it.each([
    ['an end before the start', { startTime: at(16, 12), endTime: at(16, 10) }],
    ['an empty range', { startTime: at(16, 12), endTime: at(16, 12) }],
    ['a time that is not a date', { startTime: 'tomorrow', endTime: at(16, 12) }],
    ['no times', {}],
  ])('returns 400 for %s', async (_label, range) => {
    expect((await mine().post(`/owner/courts/${courtId}/blocks`, range)).status).toBe(400);
  });

  it('returns 422 for time that is already over', async () => {
    const res = await block({ startTime: '2020-01-01T04:30:00.000Z', endTime: '2020-01-01T06:30:00.000Z' });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'BLOCK_IN_PAST' });
  });
});

describe('a block and a booking for the same time at once', () => {
  it('gives the time to exactly one of them, every time', async () => {
    const days = [17, 18, 19, 20, 21, 22];
    const results = await Promise.all(
      days.map(async (day) => {
        const [blocked, booked] = await Promise.all([block({ startTime: at(day, 10), endTime: at(day, 11) }), book(slot(day, 10))]);
        return [blocked.status, booked.status].sort();
      }),
    );
    for (const statuses of results) expect(statuses).toEqual([201, 409]);
  });
});
