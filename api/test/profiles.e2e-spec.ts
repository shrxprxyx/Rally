import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { api, startApp } from './e2e-app.js';

const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let users: Awaited<ReturnType<typeof createAuthUser>>[] = [];

beforeAll(async () => {
  await runMigrations(databaseUrl);
  users = await Promise.all([createAuthUser(), createAuthUser(), createAuthUser(), createAuthUser()]);
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  const ids = users.map((u) => u.id);
  await sql`DELETE FROM player_sports WHERE profile_id IN ${sql(ids)}`;
  await sql`DELETE FROM profiles WHERE id IN ${sql(ids)}`;
  await Promise.all(users.map((u) => u.remove()));
  await sql.end();
});

const [ana, ben, cara, dev] = [0, 1, 2, 3] as const;
const me = (i: number) => api(url, users[i]!.token);
const setup = { role: 'player', name: 'Ana', sports: [{ sport: 'badminton', skillLevel: 3 }], homeLocation: { lat: 12.9784, lng: 77.6408 } };

describe('first profile call', () => {
  it('returns 404 before the profile exists', async () => {
    const res = await me(ana).get('/me');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'PROFILE_NOT_FOUND' });
  });

  it.each([
    ['a role and no name', { role: 'player' }],
    ['a name and no role', { name: 'Ana' }],
    ['an empty body', {}],
  ])('returns 400 for %s', async (_label, body) => {
    const res = await me(ana).patch('/me', body);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'PROFILE_INCOMPLETE' });
  });

  it('creates the profile and returns it without any location', async () => {
    const res = await me(ana).patch('/me', setup);
    expect(res.status).toBe(200);
    const profile = await res.json();
    expect(profile).toEqual({
      id: users[ana]!.id,
      role: 'player',
      name: 'Ana',
      photoPath: null,
      sports: [{ sport: 'badminton', skillLevel: 3 }],
    });
    expect(JSON.stringify(profile)).not.toMatch(/location|lat|lng/i);

    const [row] = await sql`SELECT ST_Y(home_location::geometry) AS lat, ST_X(home_location::geometry) AS lng FROM profiles WHERE id = ${users[ana]!.id}`;
    expect(row).toEqual({ lat: 12.9784, lng: 77.6408 });
    expect(await (await me(ana).get('/me')).json()).toEqual(profile);
  });

  it('creates one profile when the first call is sent several times at once', async () => {
    const responses = await Promise.all(Array.from({ length: 5 }, () => me(ben).patch('/me', { role: 'court_owner', name: 'Ben' })));
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    const [row] = await sql`SELECT count(*)::int AS n FROM profiles WHERE id = ${users[ben]!.id}`;
    expect(row!.n).toBe(1);
  });
});

describe('PATCH /v1/me', () => {
  it('changes only the fields that are sent', async () => {
    const res = await me(ana).patch('/me', { name: 'Ana K', photoPath: `${users[ana]!.id}/me.jpg` });
    expect(await res.json()).toMatchObject({ name: 'Ana K', photoPath: `${users[ana]!.id}/me.jpg`, sports: [{ sport: 'badminton', skillLevel: 3 }] });
  });

  it('replaces the sports list, and an empty list clears it', async () => {
    const replaced = await me(ana).patch('/me', { sports: [{ sport: 'football', skillLevel: 5 }, { sport: 'badminton', skillLevel: 2 }] });
    expect((await replaced.json()).sports).toEqual([
      { sport: 'badminton', skillLevel: 2 },
      { sport: 'football', skillLevel: 5 },
    ]);
    const cleared = await me(ana).patch('/me', { sports: [] });
    expect((await cleared.json()).sports).toEqual([]);
  });

  it.each([
    ['a skill level above 5', { sports: [{ sport: 'badminton', skillLevel: 6 }] }],
    ['the same sport twice', { sports: [{ sport: 'badminton', skillLevel: 1 }, { sport: 'badminton', skillLevel: 2 }] }],
    ['an unknown sport', { sports: [{ sport: 'curling', skillLevel: 1 }] }],
    ['an impossible latitude', { homeLocation: { lat: 120, lng: 77 } }],
    ['a blank name', { name: '   ' }],
    ['availability, which is not supported yet', { availability: [] }],
    ['an id', { id: '00000000-0000-4000-8000-000000000099' }],
  ])('returns 400 for %s', async (_label, body) => {
    expect((await me(ana).patch('/me', body)).status).toBe(400);
  });
});

describe('role', () => {
  it('cannot be changed after it is set', async () => {
    const res = await me(ana).patch('/me', { role: 'court_owner' });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'ROLE_LOCKED' });
    expect((await (await me(ana).get('/me')).json()).role).toBe('player');
  });

  it('may be sent again unchanged', async () => {
    expect((await me(ana).patch('/me', { role: 'player', name: 'Ana' })).status).toBe(200);
  });
});

describe('other users', () => {
  it('cannot edit your profile, because /me is always the caller’s own', async () => {
    await me(cara).patch('/me', { role: 'player', name: 'Cara' });
    await me(dev).patch('/me', { role: 'player', name: 'Dev', sports: [{ sport: 'tennis', skillLevel: 4 }] });

    const before = await (await me(cara).get('/me')).json();
    expect((await me(dev).patch('/me', { name: 'Hacked', sports: [] })).status).toBe(200);
    expect(await (await me(cara).get('/me')).json()).toEqual(before);
  });
});
