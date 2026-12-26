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
let owner: Awaited<ReturnType<typeof createAuthUser>>;
let otherOwner: Awaited<ReturnType<typeof createAuthUser>>;
let player: Awaited<ReturnType<typeof createAuthUser>>;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  [owner, otherOwner, player] = await Promise.all([createAuthUser(), createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${owner.id}, 'court_owner', 'Owner A'), (${otherOwner.id}, 'court_owner', 'Owner B'), (${player.id}, 'player', 'Player')`;
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  await sql`DELETE FROM facilities WHERE owner_id IN (${owner.id}, ${otherOwner.id})`;
  await sql`DELETE FROM profiles WHERE id IN (${owner.id}, ${otherOwner.id}, ${player.id})`;
  await Promise.all([owner.remove(), otherOwner.remove(), player.remove()]);
  await sql.end();
});

const mine = () => api(url, owner.token);
const input = { name: 'Hub', address: '1 Main Road, Bengaluru', description: 'Four courts', location: { lat: 12.9784, lng: 77.6408 } };
const create = async () => (await (await mine().post('/owner/facilities', input)).json()) as { id: string };
const setStatus = (id: string, status: string, reason: string | null = null) =>
  sql`UPDATE facilities SET verification_status = ${status}, rejection_reason = ${reason} WHERE id = ${id}`;

describe('POST /v1/owner/facilities', () => {
  it('registers a facility as pending, with the location the owner gave', async () => {
    const res = await mine().post('/owner/facilities', input);
    expect(res.status).toBe(201);
    const facility = await res.json();
    expect(facility).toMatchObject({ ...input, verificationStatus: 'pending', rejectionReason: null });

    const [row] = await sql`SELECT ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng, owner_id FROM facilities WHERE id = ${facility.id}`;
    expect(row).toEqual({ lat: 12.9784, lng: 77.6408, owner_id: owner.id });
  });

  it('ignores a status sent by the owner', async () => {
    const res = await mine().post('/owner/facilities', { ...input, verificationStatus: 'verified' });
    expect((await res.json()).verificationStatus).toBe('pending');
  });

  it.each([
    ['a latitude out of range', { location: { lat: 91, lng: 77 } }],
    ['a longitude out of range', { location: { lat: 12, lng: 181 } }],
    ['no location', { location: undefined }],
    ['a blank name', { name: '  ' }],
    ['a missing address', { address: undefined }],
  ])('returns 400 for %s', async (_label, change) => {
    expect((await mine().post('/owner/facilities', { ...input, ...change })).status).toBe(400);
  });

  it('returns 401 without a login', async () => {
    expect((await api(url, undefined).post('/owner/facilities', input)).status).toBe(401);
  });
});

describe('GET /v1/owner/facilities/:id', () => {
  it('returns an own facility with its status, reason and location', async () => {
    const { id } = await create();
    await setStatus(id, 'rejected', 'Address is incomplete');
    const res = await mine().get(`/owner/facilities/${id}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id, ...input, verificationStatus: 'rejected', rejectionReason: 'Address is incomplete' });
  });

  it('returns 403 for another owner’s facility and 401 without a login', async () => {
    const { id } = await create();
    expect((await api(url, otherOwner.token).get(`/owner/facilities/${id}`)).status).toBe(403);
    expect((await api(url, undefined).get(`/owner/facilities/${id}`)).status).toBe(401);
  });

  it('returns 403 or 404 for a facility that does not exist, and 400 for a bad id', async () => {
    expect([403, 404]).toContain((await mine().get('/owner/facilities/00000000-0000-4000-8000-0000000000ff')).status);
    expect((await mine().get('/owner/facilities/not-an-id')).status).toBe(400);
  });
});

describe('GET /v1/owner/facilities', () => {
  it('lists only the owner’s own facilities, with status and rejection reason', async () => {
    const { id } = await create();
    await setStatus(id, 'rejected', 'Photos do not show the court');
    await api(url, otherOwner.token).post('/owner/facilities', { ...input, name: 'Not mine' });

    const list = await (await mine().get('/owner/facilities?limit=100')).json();
    expect(list.items.some((f: { name: string }) => f.name === 'Not mine')).toBe(false);
    expect(list.items.find((f: { id: string }) => f.id === id)).toMatchObject({
      verificationStatus: 'rejected',
      rejectionReason: 'Photos do not show the court',
    });
  });

  it('paginates', async () => {
    const page = await (await mine().get('/owner/facilities?limit=1')).json();
    expect(page).toMatchObject({ limit: 1, offset: 0 });
    expect(page.items).toHaveLength(1);
    expect((await mine().get('/owner/facilities?limit=0')).status).toBe(400);
  });
});

describe('PATCH /v1/owner/facilities/:id', () => {
  it('changes only the fields that are sent, including the location', async () => {
    const { id } = await create();
    const res = await mine().patch(`/owner/facilities/${id}`, { name: 'Renamed', location: { lat: 13.1, lng: 77.7 } });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: 'Renamed', address: input.address, location: { lat: 13.1, lng: 77.7 } });
  });

  it('sends a rejected facility back for review and clears the reason', async () => {
    const { id } = await create();
    await setStatus(id, 'rejected', 'Wrong address');
    const res = await mine().patch(`/owner/facilities/${id}`, { address: '2 Corrected Road' });
    expect(await res.json()).toMatchObject({ address: '2 Corrected Road', verificationStatus: 'pending', rejectionReason: null });
  });

  it('keeps a verified or pending facility as it was', async () => {
    const { id } = await create();
    expect((await (await mine().patch(`/owner/facilities/${id}`, { name: 'Still pending' })).json()).verificationStatus).toBe('pending');
    await setStatus(id, 'verified');
    expect((await (await mine().patch(`/owner/facilities/${id}`, { name: 'Still verified' })).json()).verificationStatus).toBe('verified');
  });

  it.each([
    ['an empty body', {}],
    ['a status change', { verificationStatus: 'verified' }],
    ['a rejection reason', { rejectionReason: 'x' }],
    ['a latitude out of range', { location: { lat: -91, lng: 0 } }],
    ['a blank name', { name: '' }],
  ])('returns 400 for %s', async (_label, body) => {
    const { id } = await create();
    expect((await mine().patch(`/owner/facilities/${id}`, body)).status).toBe(400);
  });
});
