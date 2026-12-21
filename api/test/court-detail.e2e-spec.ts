import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createFixtures, PRICE_PAISE } from './db-fixtures.js';
import { api, startApp } from './e2e-app.js';

// DIS-3: the court detail screen reads this.
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let f: Awaited<ReturnType<typeof createFixtures>>;
let facilityId: string;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  f = await createFixtures(sql);
  [{ facility_id: facilityId }] = (await sql`SELECT facility_id FROM courts WHERE id = ${f.courtId}`) as unknown as [{ facility_id: string }];
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await sql`DELETE FROM court_images WHERE court_id = ${f.courtId}`;
  await app.close();
  await f.cleanup();
  await sql.end();
});

const get = (id: string = f.courtId) => api(url, f.playerToken).get(`/courts/${id}`);

describe('GET /v1/courts/:id', () => {
  it('returns the court with its facility, hours, photos and price summary', async () => {
    await sql`INSERT INTO court_images (court_id, path, position) VALUES (${f.courtId}, ${`courts/${f.courtId}/b.jpg`}, 1), (${f.courtId}, ${`courts/${f.courtId}/a.jpg`}, 0)`;
    await sql`UPDATE price_rules SET price_paise = 60000 WHERE court_id = ${f.courtId} AND weekday = 0`;

    const res = await get();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      id: f.courtId,
      name: 'Test Court',
      sports: ['badminton'],
      requiresApproval: false,
      facility: { id: facilityId, name: 'Test', address: 'Test', location: { lat: 12.9, lng: 77.6 } },
      priceSummary: [{ sport: 'badminton', fromPaise: PRICE_PAISE, toPaise: 60_000 }],
    });
    expect(body.hours).toHaveLength(7);
    expect(body.hours[0]).toEqual({ weekday: 0, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 });
    expect(body.images.map((i: { position: number }) => i.position)).toEqual([0, 1]);
    expect(body.images[0].url).toContain(`/object/public/court-images/courts/${f.courtId}/a.jpg`);
  });

  it('does not leak owner details, raw price rules or storage paths', async () => {
    const body = await (await get()).json();
    expect(body).not.toHaveProperty('prices');
    expect(body).not.toHaveProperty('facilityId');
    expect(body.facility).not.toHaveProperty('ownerId');
    expect(body.facility).not.toHaveProperty('verificationStatus');
    expect(body.images[0]).not.toHaveProperty('path');
  });

  it('returns 404 for an unknown court and for a facility that is not verified', async () => {
    expect((await get('00000000-0000-4000-8000-000000000000')).status).toBe(404);
    await sql`UPDATE facilities SET verification_status = 'pending' WHERE id = ${facilityId}`;
    try {
      expect((await get()).status).toBe(404);
    } finally {
      await sql`UPDATE facilities SET verification_status = 'verified' WHERE id = ${facilityId}`;
    }
  });

  it('rejects a bad id, and needs a login', async () => {
    expect((await get('not-a-uuid')).status).toBe(400);
    expect((await api(url, undefined).get(`/courts/${f.courtId}`)).status).toBe(401);
  });
});
