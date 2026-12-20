import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { api, startApp } from './e2e-app.js';

// OWN-3: court photos go straight to Supabase Storage through a link the API signs, and are then added to the court.
const databaseUrl = process.env.DATABASE_URL!;
const supabaseUrl = process.env.SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let owner: Awaited<ReturnType<typeof createAuthUser>>;
let player: Awaited<ReturnType<typeof createAuthUser>>;
let facilityId: string;
let courtA: string;
let courtB: string;
// Every file the tests upload, so the bucket is left empty even when a photo was never added to a court.
const uploaded: string[] = [];

// A real 1x1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

beforeAll(async () => {
  await runMigrations(databaseUrl);
  [owner, player] = await Promise.all([createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${owner.id}, 'court_owner', 'Image Owner'), (${player.id}, 'player', 'Image Player')`;
  ({ app, url } = await startApp());
  facilityId = (await (await mine().post('/owner/facilities', { name: 'Image Hub', address: 'Main Road', location: { lat: 12.9, lng: 77.6 } })).json()).id;
  courtA = await newCourt();
  courtB = await newCourt();
});

afterAll(async () => {
  await app.close();
  await Promise.all(uploaded.map((path) => fetch(`${supabaseUrl}/storage/v1/object/court-images/${path}`, { method: 'DELETE', headers: admin })));
  await sql`DELETE FROM court_images WHERE court_id IN (SELECT id FROM courts WHERE facility_id = ${facilityId})`;
  await sql`DELETE FROM court_sports WHERE court_id IN (SELECT id FROM courts WHERE facility_id = ${facilityId})`;
  await sql`DELETE FROM courts WHERE facility_id = ${facilityId}`;
  await sql`DELETE FROM facilities WHERE id = ${facilityId}`;
  await sql`DELETE FROM profiles WHERE id IN (${owner.id}, ${player.id})`;
  await Promise.all([owner.remove(), player.remove()]);
  await sql.end();
});

const admin = { apikey: serviceKey, authorization: `Bearer ${serviceKey}` };
const mine = () => api(url, owner.token);
const newCourt = async () => (await (await mine().post(`/owner/facilities/${facilityId}/courts`, { name: 'Court', sports: ['badminton'] })).json()).id as string;
const requestUpload = (court: string, contentType = 'image/png') => mine().post(`/owner/courts/${court}/uploads`, { contentType });
const add = (court: string, path: string) => mine().post(`/owner/courts/${court}/images`, { path });
const remove = (court: string, imageId: string) =>
  fetch(`${url}/v1/owner/courts/${court}/images/${imageId}`, { method: 'DELETE', headers: { authorization: `Bearer ${owner.token}` } });
const imageRows = async (court: string) =>
  (await sql`SELECT id, path, position FROM court_images WHERE court_id = ${court} ORDER BY position`) as unknown as { id: string; path: string; position: number }[];

// Asks for a link and uploads a PNG with it, the way the app does. Returns the path.
async function upload(court: string): Promise<string> {
  const link = await (await requestUpload(court)).json();
  const form = new FormData();
  form.append('cacheControl', '3600');
  form.append('', new Blob([PNG], { type: 'image/png' }));
  const res = await fetch(link.uploadUrl, { method: 'PUT', body: form });
  expect(res.status).toBe(200);
  uploaded.push(link.path);
  return link.path;
}

describe('POST /v1/owner/courts/:id/uploads', () => {
  it('gives a signed link for a new file inside the court’s own folder', async () => {
    const res = await requestUpload(courtA, 'image/webp');
    expect(res.status).toBe(201);
    const link = await res.json();
    expect(link.bucket).toBe('court-images');
    expect(link.path).toMatch(new RegExp(`^courts/${courtA}/[0-9a-f-]{36}\\.webp$`));
    expect(link.uploadUrl).toContain(`/storage/v1/object/upload/sign/court-images/${link.path}?token=`);
    expect(link.token).toBeTruthy();
  });

  it('gives a different path every time', async () => {
    const [a, b] = await Promise.all([requestUpload(courtA), requestUpload(courtA)]);
    expect((await a.json()).path).not.toBe((await b.json()).path);
  });

  it.each([['a gif', { contentType: 'image/gif' }], ['a pdf', { contentType: 'application/pdf' }], ['no type', {}]])('returns 400 for %s', async (_label, body) => {
    expect((await mine().post(`/owner/courts/${courtA}/uploads`, body)).status).toBe(400);
  });
});

describe('adding a photo', () => {
  it('adds an uploaded file as the first photo, with a public link that serves the image', async () => {
    const path = await upload(courtA);
    const res = await add(courtA, path);
    expect(res.status).toBe(201);
    const image = await res.json();
    expect(image).toMatchObject({ path, position: 0, url: `${supabaseUrl}/storage/v1/object/public/court-images/${path}` });

    const served = await fetch(image.url);
    expect(served.status).toBe(200);
    expect(served.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await served.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it('shows the photos, in order, on the owner’s court list', async () => {
    const path = await upload(courtA);
    await add(courtA, path);
    const list = await (await mine().get(`/owner/facilities/${facilityId}/courts`)).json();
    const images = list.items.find((c: { id: string }) => c.id === courtA).images;
    expect(images.map((i: { position: number }) => i.position)).toEqual([0, 1]);
    expect(images[1]).toMatchObject({ path, url: expect.stringContaining(path) });
  });

  it('returns 422 when the file has not been uploaded, and adds nothing', async () => {
    const link = await (await requestUpload(courtB)).json();
    const res = await add(courtB, link.path);
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'IMAGE_NOT_UPLOADED' });
    expect(await imageRows(courtB)).toEqual([]);
  });

  it('adds the same file only once', async () => {
    const path = await upload(courtB);
    const first = await (await add(courtB, path)).json();
    const again = await (await add(courtB, path)).json();
    expect(again.id).toBe(first.id);
    expect(await imageRows(courtB)).toHaveLength(1);
  });

  it('refuses a path from another court, and a path that is not one of ours', async () => {
    const otherCourtsFile = await upload(courtA);
    const wrongCourt = await add(courtB, otherCourtsFile);
    expect(wrongCourt.status).toBe(400);
    expect(await wrongCourt.json()).toMatchObject({ code: 'INVALID_IMAGE_PATH' });
    for (const path of ['not-a-path', '../etc/passwd', `courts/${courtB}/${randomUUID()}.gif`, `courts/${courtB}/${randomUUID()}.png/extra`]) {
      expect((await add(courtB, path)).status).toBe(400);
    }
  });

  it('gives each of several photos added at the same moment its own position', async () => {
    const court = await newCourt();
    const paths = await Promise.all(Array.from({ length: 5 }, () => upload(court)));
    const responses = await Promise.all(paths.map((p) => add(court, p)));
    expect(responses.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect((await imageRows(court)).map((r) => r.position)).toEqual([0, 1, 2, 3, 4]);
  });

  it('stops at the limit of photos', async () => {
    const court = await newCourt();
    const ready = await upload(court);
    for (let i = 0; i < 10; i++) await sql`INSERT INTO court_images (court_id, path, position) VALUES (${court}, ${`courts/${court}/${randomUUID()}.png`}, ${i})`;

    const link = await requestUpload(court);
    expect(link.status).toBe(422);
    expect(await link.json()).toMatchObject({ code: 'TOO_MANY_IMAGES' });
    const res = await add(court, ready);
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'TOO_MANY_IMAGES' });
    expect(await imageRows(court)).toHaveLength(10);
  });
});

describe('DELETE /v1/owner/courts/:id/images/:imageId', () => {
  it('removes the photo and the file, and the next photo goes after the last one', async () => {
    const court = await newCourt();
    const first = await (await add(court, await upload(court))).json();
    const second = await (await add(court, await upload(court))).json();

    expect((await remove(court, first.id)).status).toBe(204);
    expect((await fetch(first.url)).status).toBe(400); // Storage answers a missing public file with 400 and a 404 body
    expect((await fetch(second.url)).status).toBe(200);

    const third = await (await add(court, await upload(court))).json();
    expect(third.position).toBe(2);
    expect((await imageRows(court)).map((r) => r.position)).toEqual([1, 2]);
  });

  it('returns 404 for a photo of another court, or one that is already gone, and 400 for a malformed id', async () => {
    const image = await (await add(courtA, await upload(courtA))).json();
    expect((await remove(courtB, image.id)).status).toBe(404);
    expect((await imageRows(courtA)).some((r) => r.id === image.id)).toBe(true);

    expect((await remove(courtA, image.id)).status).toBe(204);
    expect((await remove(courtA, image.id)).status).toBe(404);
    expect((await remove(courtA, 'not-a-uuid')).status).toBe(400);
  });
});

describe('writing straight to the bucket', () => {
  it('is not allowed for owners, players or the public', async () => {
    const path = `courts/${courtA}/${randomUUID()}.png`;
    const form = () => {
      const f = new FormData();
      f.append('', new Blob([PNG], { type: 'image/png' }));
      return f;
    };
    const tries = [
      { apikey: anonKey },
      { apikey: anonKey, authorization: `Bearer ${owner.token}` },
      { apikey: anonKey, authorization: `Bearer ${player.token}` },
    ];
    for (const headers of tries) {
      const res = await fetch(`${supabaseUrl}/storage/v1/object/court-images/${path}`, { method: 'POST', headers, body: form() });
      expect(res.status).toBeGreaterThanOrEqual(400);
    }
    const exists = await fetch(`${supabaseUrl}/storage/v1/object/info/court-images/${path}`, { headers: admin });
    expect(exists.ok).toBe(false);
  });
});
