import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { api, startApp } from './e2e-app.js';

// NFR-6: an owner only touches their own facilities and courts, and players never use `/owner/*`.
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let ana: Awaited<ReturnType<typeof createAuthUser>>;
let ben: Awaited<ReturnType<typeof createAuthUser>>;
let player: Awaited<ReturnType<typeof createAuthUser>>;
let facilityId: string; // Ana's
let courtId: string; // Ana's

beforeAll(async () => {
  await runMigrations(databaseUrl);
  [ana, ben, player] = await Promise.all([createAuthUser(), createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${ana.id}, 'court_owner', 'Ana'), (${ben.id}, 'court_owner', 'Ben'), (${player.id}, 'player', 'Player')`;
  ({ app, url } = await startApp());
  const created = await api(url, ana.token).post('/owner/facilities', { name: 'Ana Hub', address: 'Somewhere', location: { lat: 12.9, lng: 77.6 } });
  facilityId = (await created.json()).id;
  const court = await api(url, ana.token).post(`/owner/facilities/${facilityId}/courts`, { name: 'Ana Court', sports: ['badminton'] });
  courtId = (await court.json()).id;
});

afterAll(async () => {
  await app.close();
  await sql`DELETE FROM bookings WHERE court_id = ${courtId}`;
  await sql`DELETE FROM price_rules WHERE court_id = ${courtId}`;
  await sql`DELETE FROM court_sports WHERE court_id = ${courtId}`;
  await sql`DELETE FROM operating_hours WHERE court_id = ${courtId}`;
  await sql`DELETE FROM courts WHERE id = ${courtId}`;
  await sql`DELETE FROM facilities WHERE owner_id IN (${ana.id}, ${ben.id})`;
  await sql`DELETE FROM profiles WHERE id IN (${ana.id}, ${ben.id}, ${player.id})`;
  await Promise.all([ana.remove(), ben.remove(), player.remove()]);
  await sql.end();
});

let blockId: string; // Ana's, created in the first court test
const del = (token: string, court: string, id: string) =>
  fetch(`${url}/v1/owner/courts/${court}/blocks/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
const block = { startTime: '2031-02-03T04:30:00.000Z', endTime: '2031-02-03T05:30:00.000Z' };
const blockRows = async () => (await sql`SELECT count(*)::int AS n FROM bookings WHERE court_id = ${courtId}`)[0]!.n as number;
const facilityName = async () => (await sql`SELECT name FROM facilities WHERE id = ${facilityId}`)[0]!.name as string;

describe('facilities', () => {
  it('lets the owner edit their own facility', async () => {
    expect((await api(url, ana.token).patch(`/owner/facilities/${facilityId}`, { name: 'Ana Renamed' })).status).toBe(200);
    expect(await facilityName()).toBe('Ana Renamed');
  });

  it('returns 403 to another owner, and changes nothing', async () => {
    const res = await api(url, ben.token).patch(`/owner/facilities/${facilityId}`, { name: 'Ben was here' });
    expect(res.status).toBe(403);
    expect(await facilityName()).toBe('Ana Renamed');
  });

  it('returns 404 for a facility that does not exist and 400 for a malformed id', async () => {
    expect((await api(url, ana.token).patch(`/owner/facilities/${randomUUID()}`, { name: 'x' })).status).toBe(404);
    expect((await api(url, ana.token).patch('/owner/facilities/not-a-uuid', { name: 'x' })).status).toBe(400);
  });
});

describe('courts', () => {
  const hours = { hours: [{ weekday: 1, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 }] };
  const courtName = async () => (await sql`SELECT name FROM courts WHERE id = ${courtId}`)[0]!.name as string;
  const courtCount = async () => (await sql`SELECT count(*)::int AS n FROM courts WHERE facility_id = ${facilityId}`)[0]!.n as number;
  const priceRows = async () => (await sql`SELECT count(*)::int AS n FROM price_rules WHERE court_id = ${courtId}`)[0]!.n as number;
  const price = { prices: [{ sport: 'badminton', weekday: 1, startTime: '06:00', endTime: '22:00', pricePaise: 30_000 }] };
  const hourRows = async () => (await sql`SELECT count(*)::int AS n FROM operating_hours WHERE court_id = ${courtId}`)[0]!.n as number;

  it('lets the owner manage their own court', async () => {
    const as = api(url, ana.token);
    expect((await as.patch(`/owner/courts/${courtId}`, { name: 'Ana Court 2' })).status).toBe(200);
    expect((await as.put(`/owner/courts/${courtId}/hours`, hours)).status).toBe(200);
    expect(await hourRows()).toBe(1);
    expect((await as.put(`/owner/courts/${courtId}/prices`, price)).status).toBe(200);
    expect(await priceRows()).toBe(1);
    const created = await as.post(`/owner/courts/${courtId}/blocks`, block);
    expect(created.status).toBe(201);
    blockId = (await created.json()).id;
    expect(await blockRows()).toBe(1);
    expect((await as.get(`/owner/courts/${courtId}/blocks`)).status).toBe(200);
  });

  it('returns 403 to another owner on every court route, and changes nothing', async () => {
    const as = api(url, ben.token);
    const before = await courtCount();
    expect((await as.post(`/owner/facilities/${facilityId}/courts`, { name: 'Ben court', sports: ['tennis'] })).status).toBe(403);
    expect((await as.get(`/owner/facilities/${facilityId}/courts`)).status).toBe(403);
    expect((await as.patch(`/owner/courts/${courtId}`, { name: 'Ben was here' })).status).toBe(403);
    expect((await as.put(`/owner/courts/${courtId}/hours`, { hours: [] })).status).toBe(403);
    expect((await as.put(`/owner/courts/${courtId}/prices`, { prices: [] })).status).toBe(403);
    expect((await as.post(`/owner/courts/${courtId}/blocks`, { ...block, startTime: '2031-02-04T04:30:00.000Z', endTime: '2031-02-04T05:30:00.000Z' })).status).toBe(403);
    expect((await as.get(`/owner/courts/${courtId}/blocks`)).status).toBe(403);
    expect((await del(ben.token, courtId, blockId)).status).toBe(403);
    expect((await as.post(`/owner/courts/${courtId}/uploads`, { contentType: 'image/png' })).status).toBe(403);
    expect((await as.post(`/owner/courts/${courtId}/images`, { path: `courts/${courtId}/${randomUUID()}.png` })).status).toBe(403);
    expect((await as.delete(`/owner/courts/${courtId}/images/${randomUUID()}`)).status).toBe(403);

    expect(await courtCount()).toBe(before);
    expect(await courtName()).toBe('Ana Court 2');
    expect(await hourRows()).toBe(1);
    expect(await priceRows()).toBe(1);
    expect(await blockRows()).toBe(1);
  });

  it('returns 404 for a court that does not exist', async () => {
    expect((await api(url, ana.token).patch(`/owner/courts/${randomUUID()}`, { name: 'x' })).status).toBe(404);
    expect((await api(url, ana.token).put(`/owner/courts/${randomUUID()}/hours`, hours)).status).toBe(404);
    expect((await api(url, ana.token).put(`/owner/courts/${randomUUID()}/prices`, price)).status).toBe(404);
    expect((await api(url, ana.token).post(`/owner/courts/${randomUUID()}/blocks`, block)).status).toBe(404);
    expect((await api(url, ana.token).get(`/owner/courts/${randomUUID()}/blocks`)).status).toBe(404);
    expect((await del(ana.token, randomUUID(), blockId)).status).toBe(404);
    expect((await api(url, ana.token).post(`/owner/courts/${randomUUID()}/uploads`, { contentType: 'image/png' })).status).toBe(404);
  });
});

describe('players', () => {
  it('get 403 on every /owner route, even for their own id', async () => {
    const as = api(url, player.token);
    expect((await as.post('/owner/facilities', { name: 'x', address: 'y', location: { lat: 1, lng: 1 } })).status).toBe(403);
    expect((await as.get('/owner/facilities')).status).toBe(403);
    expect((await as.patch(`/owner/facilities/${facilityId}`, { name: 'x' })).status).toBe(403);
    expect(await facilityName()).toBe('Ana Renamed');
  });

  it('get 403 on every court route as well', async () => {
    const as = api(url, player.token);
    expect((await as.post(`/owner/facilities/${facilityId}/courts`, { name: 'x', sports: ['tennis'] })).status).toBe(403);
    expect((await as.get(`/owner/facilities/${facilityId}/courts`)).status).toBe(403);
    expect((await as.patch(`/owner/courts/${courtId}`, { name: 'x' })).status).toBe(403);
    expect((await as.put(`/owner/courts/${courtId}/hours`, { hours: [] })).status).toBe(403);
    expect((await as.put(`/owner/courts/${courtId}/prices`, { prices: [] })).status).toBe(403);
    expect((await as.post(`/owner/courts/${courtId}/blocks`, block)).status).toBe(403);
    expect((await as.get(`/owner/courts/${courtId}/blocks`)).status).toBe(403);
    expect((await del(player.token, courtId, blockId)).status).toBe(403);
    expect((await as.post(`/owner/courts/${courtId}/uploads`, { contentType: 'image/png' })).status).toBe(403);
    expect((await as.post(`/owner/courts/${courtId}/images`, { path: `courts/${courtId}/${randomUUID()}.png` })).status).toBe(403);
    expect((await as.delete(`/owner/courts/${courtId}/images/${randomUUID()}`)).status).toBe(403);
    expect(await blockRows()).toBe(1);
  });

  it('and anyone without a login gets 401', async () => {
    expect((await api(url, undefined).get('/owner/facilities')).status).toBe(401);
    expect((await api(url, undefined).patch(`/owner/facilities/${facilityId}`, { name: 'x' })).status).toBe(401);
  });
});
