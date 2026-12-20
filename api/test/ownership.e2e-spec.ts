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

beforeAll(async () => {
  await runMigrations(databaseUrl);
  [ana, ben, player] = await Promise.all([createAuthUser(), createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${ana.id}, 'court_owner', 'Ana'), (${ben.id}, 'court_owner', 'Ben'), (${player.id}, 'player', 'Player')`;
  ({ app, url } = await startApp());
  const created = await api(url, ana.token).post('/owner/facilities', { name: 'Ana Hub', address: 'Somewhere', location: { lat: 12.9, lng: 77.6 } });
  facilityId = (await created.json()).id;
});

afterAll(async () => {
  await app.close();
  await sql`DELETE FROM facilities WHERE owner_id IN (${ana.id}, ${ben.id})`;
  await sql`DELETE FROM profiles WHERE id IN (${ana.id}, ${ben.id}, ${player.id})`;
  await Promise.all([ana.remove(), ben.remove(), player.remove()]);
  await sql.end();
});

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

describe('players', () => {
  it('get 403 on every /owner route, even for their own id', async () => {
    const as = api(url, player.token);
    expect((await as.post('/owner/facilities', { name: 'x', address: 'y', location: { lat: 1, lng: 1 } })).status).toBe(403);
    expect((await as.get('/owner/facilities')).status).toBe(403);
    expect((await as.patch(`/owner/facilities/${facilityId}`, { name: 'x' })).status).toBe(403);
    expect(await facilityName()).toBe('Ana Renamed');
  });

  it('and anyone without a login gets 401', async () => {
    expect((await api(url, undefined).get('/owner/facilities')).status).toBe(401);
    expect((await api(url, undefined).patch(`/owner/facilities/${facilityId}`, { name: 'x' })).status).toBe(401);
  });
});
