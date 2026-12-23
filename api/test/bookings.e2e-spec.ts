import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createFixtures } from './db-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let f: Awaited<ReturnType<typeof createFixtures>>;
let other: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  f = await createFixtures(sql);
  other = await createFixtures(sql);
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  await f.cleanup();
  await other.cleanup();
  await sql.end();
});

const body = (day: number, hour: number, extra: object = {}) => ({
  courtId: f.courtId,
  sport: 'badminton',
  ...slot(day, hour),
  ...extra,
});
const player = () => api(url, f.playerToken);
const countBookings = async () => {
  const [row] = await sql`SELECT count(*)::int AS n FROM bookings WHERE court_id = ${f.courtId}`;
  return row!.n as number;
};

describe('POST /v1/bookings', () => {
  it('confirms a booking on a free slot', async () => {
    const res = await player().post('/bookings', body(1, 10));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      courtId: f.courtId,
      sport: 'badminton',
      status: 'confirmed',
      startTime: slot(1, 10).startTime,
      endTime: slot(1, 10).endTime,
    });
  });

  it('starts as pending when the court needs approval', async () => {
    await sql`UPDATE courts SET requires_approval = true WHERE id = ${f.courtId}`;
    try {
      const res = await player().post('/bookings', body(2, 10));
      expect(res.status).toBe(201);
      expect(await res.json()).toMatchObject({ status: 'pending' });
    } finally {
      await sql`UPDATE courts SET requires_approval = false WHERE id = ${f.courtId}`;
    }
  });

  it('blocks a pending request from being booked again', async () => {
    await sql`UPDATE courts SET requires_approval = true WHERE id = ${f.courtId}`;
    try {
      expect((await player().post('/bookings', body(3, 10))).status).toBe(201);
    } finally {
      await sql`UPDATE courts SET requires_approval = false WHERE id = ${f.courtId}`;
    }
    expect((await player().post('/bookings', body(3, 10))).status).toBe(409);
  });

  it('rejects a request without a login', async () => {
    expect((await api(url, undefined).post('/bookings', body(4, 10))).status).toBe(401);
    expect((await api(url, 'not-a-token').post('/bookings', body(4, 10))).status).toBe(401);
  });

  it('rejects an invalid body with 400', async () => {
    const res = await player().post('/bookings', { courtId: 'nope' });
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown court', async () => {
    expect((await player().post('/bookings', body(4, 10, { courtId: randomUUID() }))).status).toBe(404);
  });

  it('returns 404 for a court of an unverified facility', async () => {
    await sql`UPDATE facilities SET verification_status = 'pending' WHERE id = (SELECT facility_id FROM courts WHERE id = ${f.courtId})`;
    try {
      expect((await player().post('/bookings', body(4, 10))).status).toBe(404);
    } finally {
      await sql`UPDATE facilities SET verification_status = 'verified' WHERE id = (SELECT facility_id FROM courts WHERE id = ${f.courtId})`;
    }
  });

  it.each([
    ['a sport the court does not offer', () => body(4, 10, { sport: 'football' }), 'SPORT_NOT_OFFERED'],
    ['a slot in the past', () => ({ sport: 'badminton', ...slotInPast() }), 'SLOT_IN_PAST'],
    ['a slot before opening', () => body(4, 5), 'OUTSIDE_OPERATING_HOURS'],
    ['a slot after closing', () => body(4, 22), 'OUTSIDE_OPERATING_HOURS'],
    ['a start off the slot grid', () => body(4, 10, shifted(slot(4, 10), 30)), 'SLOT_MISALIGNED'],
  ])('returns 422 for %s', async (_name, payload, code) => {
    const res = await player().post('/bookings', { courtId: f.courtId, ...payload() });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code });
  });

  it('returns 422 for a day the court has no hours', async () => {
    // 2031-01-05 is a Sunday (weekday 0).
    await sql`DELETE FROM operating_hours WHERE court_id = ${other.courtId} AND weekday = 0`;
    const res = await player().post('/bookings', { ...body(5, 10), courtId: other.courtId });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'OUTSIDE_OPERATING_HOURS' });
  });
});

describe('Idempotency-Key', () => {
  it('returns the saved response and creates no second booking', async () => {
    const headers = { 'idempotency-key': `key-${randomUUID()}` };
    const before = await countBookings();
    const first = await player().post('/bookings', body(6, 10), headers);
    const replay = await player().post('/bookings', body(6, 10), headers);

    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(await replay.json()).toEqual(await first.json());
    expect(await countBookings()).toBe(before + 1);
  });

  it('keeps one booking when the same request races itself', async () => {
    const headers = { 'idempotency-key': `key-${randomUUID()}` };
    const before = await countBookings();
    const responses = await Promise.all(Array.from({ length: 5 }, () => player().post('/bookings', body(7, 10), headers)));
    const statuses = responses.map((r) => r.status);

    expect(statuses).toContain(201);
    expect(statuses.every((s) => s === 201 || s === 409)).toBe(true);
    expect(await countBookings()).toBe(before + 1);
  });

  it('does not save a failed request, so the key can be used again', async () => {
    const key = `key-${randomUUID()}`;
    expect((await player().post('/bookings', body(8, 10), { 'idempotency-key': `other-${randomUUID()}` })).status).toBe(201);
    expect((await player().post('/bookings', body(8, 10), { 'idempotency-key': key })).status).toBe(409);
    const rows = await sql`SELECT 1 FROM idempotency_keys WHERE key = ${key}`;
    expect(rows).toHaveLength(0);
  });

  it('keeps keys separate for each user', async () => {
    const headers = { 'idempotency-key': `key-${randomUUID()}` };
    const mine = await player().post('/bookings', body(9, 10), headers);
    const theirs = await api(url, other.playerToken).post('/bookings', { ...body(9, 10), courtId: other.courtId }, headers);
    expect(mine.status).toBe(201);
    expect(theirs.status).toBe(201);
    expect((await theirs.json()).id).not.toBe((await mine.json()).id);
  });

  it('rejects a key that is too short', async () => {
    expect((await player().post('/bookings', body(9, 11), { 'idempotency-key': 'x' })).status).toBe(400);
  });
});

describe('GET /v1/bookings', () => {
  it('lists only own bookings, newest start first, with pagination', async () => {
    for (const hour of [10, 11, 12]) await player().post('/bookings', body(20, hour));
    await api(url, other.playerToken).post('/bookings', { ...body(20, 10), courtId: other.courtId });

    const all = await (await player().get('/bookings?limit=100')).json();
    expect(all.items.every((b: { courtId: string }) => b.courtId === f.courtId)).toBe(true);
    const starts = all.items.map((b: { startTime: string }) => b.startTime);
    expect(starts).toEqual([...starts].sort().reverse());

    const page1 = await (await player().get('/bookings?limit=2')).json();
    const page2 = await (await player().get('/bookings?limit=2&offset=2')).json();
    expect(page1).toMatchObject({ limit: 2, offset: 0 });
    expect(page1.items).toHaveLength(2);
    expect(page2.items[0].id).toBe(all.items[2].id);
  });

  it('defaults to 20 per page and rejects a bad limit', async () => {
    expect((await (await player().get('/bookings')).json()).limit).toBe(20);
    expect((await player().get('/bookings?limit=0')).status).toBe(400);
  });
});

describe('GET /v1/bookings/:id', () => {
  it('returns an own booking', async () => {
    const created = await (await player().post('/bookings', body(21, 10))).json();
    const res = await player().get(`/bookings/${created.id}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ...created, courtName: expect.any(String) });
  });

  it("returns 404 for someone else's booking", async () => {
    const created = await (await player().post('/bookings', body(21, 11))).json();
    expect((await api(url, other.playerToken).get(`/bookings/${created.id}`)).status).toBe(404);
  });

  it('returns 404 for an unknown id and 400 for a malformed one', async () => {
    expect((await player().get(`/bookings/${randomUUID()}`)).status).toBe(404);
    expect((await player().get('/bookings/not-a-uuid')).status).toBe(400);
  });
});

function slotInPast() {
  return { startTime: '2020-01-01T04:30:00.000Z', endTime: '2020-01-01T05:30:00.000Z' };
}

// Moves a slot's start later by `minutes`, keeping the one-hour length.
function shifted(s: { startTime: string; endTime: string }, minutes: number) {
  const move = (iso: string) => new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
  return { startTime: move(s.startTime), endTime: move(s.endTime) };
}
