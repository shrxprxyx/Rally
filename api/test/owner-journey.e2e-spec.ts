import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// Part 5, "Done when": an owner registers a facility, adds a court with hours, prices and an image, and blocks a
// time range. The facility is invisible to players while `pending`, and becomes visible when set to `verified`
// in the dashboard (here, with SQL). Visible means bookable: the player-facing court list arrives in part 6.
const databaseUrl = process.env.DATABASE_URL!;
const supabaseUrl = process.env.SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let owner: Awaited<ReturnType<typeof createAuthUser>>;
let player: Awaited<ReturnType<typeof createAuthUser>>;
let facilityId = '';
let courtId = '';
let imagePath = '';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

beforeAll(async () => {
  await runMigrations(databaseUrl);
  [owner, player] = await Promise.all([createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${owner.id}, 'court_owner', 'Journey Owner'), (${player.id}, 'player', 'Journey Player')`;
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  if (imagePath) await fetch(`${supabaseUrl}/storage/v1/object/court-images/${imagePath}`, { method: 'DELETE', headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` } });
  await sql`DELETE FROM wallet_transactions WHERE wallet_id IN (SELECT id FROM wallets WHERE profile_id = ${player.id})`;
  await sql`DELETE FROM bookings WHERE court_id = ${courtId}`;
  await sql`DELETE FROM wallets WHERE profile_id = ${player.id}`;
  await sql`DELETE FROM idempotency_keys WHERE profile_id = ${player.id}`;
  await sql`DELETE FROM court_images WHERE court_id = ${courtId}`;
  await sql`DELETE FROM price_rules WHERE court_id = ${courtId}`;
  await sql`DELETE FROM operating_hours WHERE court_id = ${courtId}`;
  await sql`DELETE FROM court_sports WHERE court_id = ${courtId}`;
  await sql`DELETE FROM courts WHERE id = ${courtId}`;
  await sql`DELETE FROM facilities WHERE id = ${facilityId}`;
  await sql`DELETE FROM profiles WHERE id IN (${owner.id}, ${player.id})`;
  await Promise.all([owner.remove(), player.remove()]);
  await sql.end();
});

describe('owner sets up a court, then a player books it', () => {
  const mine = () => api(url, owner.token);
  const playing = () => api(url, player.token);
  const days = Array.from({ length: 7 }, (_, weekday) => weekday);
  // 10:00 to 11:00 IST on 2031-01-15 is blocked for maintenance.
  const blocked = { startTime: '2031-01-15T04:30:00.000Z', endTime: '2031-01-15T05:30:00.000Z' };

  it('registers a facility, which starts as pending', async () => {
    const res = await mine().post('/owner/facilities', { name: 'Journey Hub', address: '1 Main Road', location: { lat: 12.97, lng: 77.64 } });
    expect(res.status).toBe(201);
    const facility = await res.json();
    facilityId = facility.id;
    expect(facility.verificationStatus).toBe('pending');
  });

  it('adds a court with hours, prices and a photo, and blocks a time range', async () => {
    courtId = (await (await mine().post(`/owner/facilities/${facilityId}/courts`, { name: 'Court 1', sports: ['badminton'] })).json()).id;
    expect((await mine().put(`/owner/courts/${courtId}/hours`, { hours: days.map((weekday) => ({ weekday, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 })) })).status).toBe(200);
    expect((await mine().put(`/owner/courts/${courtId}/prices`, { prices: days.map((weekday) => ({ sport: 'badminton', weekday, startTime: '06:00', endTime: '22:00', pricePaise: 40_000 })) })).status).toBe(200);

    const link = await (await mine().post(`/owner/courts/${courtId}/uploads`, { contentType: 'image/png' })).json();
    imagePath = link.path;
    const form = new FormData();
    form.append('', new Blob([PNG], { type: 'image/png' }));
    expect((await fetch(link.uploadUrl, { method: 'PUT', body: form })).status).toBe(200);
    expect((await mine().post(`/owner/courts/${courtId}/images`, { path: link.path })).status).toBe(201);

    expect((await mine().post(`/owner/courts/${courtId}/blocks`, blocked)).status).toBe(201);
  });

  it('shows the owner everything they set', async () => {
    const court = (await (await mine().get(`/owner/facilities/${facilityId}/courts`)).json()).items[0];
    expect(court).toMatchObject({ name: 'Court 1', sports: ['badminton'] });
    expect(court.hours).toHaveLength(7);
    expect(court.prices).toHaveLength(7);
    expect(court.images).toEqual([expect.objectContaining({ path: imagePath, position: 0 })]);
    expect((await (await mine().get(`/owner/courts/${courtId}/blocks`)).json()).items).toEqual([expect.objectContaining(blocked)]);
  });

  it('is invisible to players while the facility is pending', async () => {
    await playing().post('/me/wallet/top-up', { amountPaise: 200_000 });
    expect((await playing().post('/bookings', { courtId, sport: 'badminton', ...slot(15, 12) })).status).toBe(404);
  });

  it('becomes visible once the facility is verified, apart from the blocked time', async () => {
    await sql`UPDATE facilities SET verification_status = 'verified' WHERE id = ${facilityId}`;
    const open = await playing().post('/bookings', { courtId, sport: 'badminton', ...slot(15, 12) });
    expect(open.status).toBe(201);
    expect(await open.json()).toMatchObject({ amountPaise: 40_000, status: 'confirmed' });

    const maintenance = await playing().post('/bookings', { courtId, sport: 'badminton', ...slot(15, 10) });
    expect(maintenance.status).toBe(409);
  });

  it('hides the facility again if it goes back to rejected, and the owner sees why', async () => {
    await sql`UPDATE facilities SET verification_status = 'rejected', rejection_reason = 'Address could not be checked' WHERE id = ${facilityId}`;
    expect((await playing().post('/bookings', { courtId, sport: 'badminton', ...slot(16, 12) })).status).toBe(404);
    const list = await (await mine().get('/owner/facilities')).json();
    expect(list.items.find((f: { id: string }) => f.id === facilityId)).toMatchObject({ verificationStatus: 'rejected', rejectionReason: 'Address could not be checked' });
  });
});
