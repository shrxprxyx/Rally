import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createFixtures, PRICE_PAISE } from './db-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// DIS-3: live slots. The booking screen reads this to decide what to offer.
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let f: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  f = await createFixtures(sql);
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  await f.cleanup();
  await sql.end();
});

// The Asia/Kolkata calendar date of a test slot.
const dateOf = (day: number) => new Date(Date.parse(slot(day, 12).startTime) + 330 * 60_000).toISOString().slice(0, 10);
const get = (date: string, id: string = f.courtId) => api(url, f.playerToken).get(`/courts/${id}/slots?date=${date}`);
const find = (body: { slots: { startTime: string; taken: boolean; prices: unknown[] }[] }, day: number, hour: number) =>
  body.slots.find((s) => s.startTime === slot(day, hour).startTime);

describe('GET /v1/courts/:id/slots', () => {
  it('lists every slot of the day from opening to closing, free, with a price', async () => {
    const res = await get(dateOf(10));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.date).toBe(dateOf(10));
    expect(body.slots).toHaveLength(16);
    expect(body.slots[0].startTime).toBe(slot(10, 6).startTime);
    expect(body.slots[15].endTime).toBe(slot(10, 21).endTime);
    expect(body.slots.every((s: { taken: boolean }) => !s.taken)).toBe(true);
    expect(body.slots[0].prices).toEqual([{ sport: 'badminton', pricePaise: PRICE_PAISE }]);
  });

  it('shows a slot as taken straight after it is booked, and only that slot', async () => {
    const book = await api(url, f.playerToken).post('/bookings', { courtId: f.courtId, sport: 'badminton', ...slot(11, 10) });
    expect(book.status).toBe(201);
    const body = await (await get(dateOf(11))).json();
    expect(find(body, 11, 10)!.taken).toBe(true);
    expect(find(body, 11, 9)!.taken).toBe(false); // back to back, so still free
    expect(find(body, 11, 11)!.taken).toBe(false);
  });

  it('shows a cancelled booking as free again', async () => {
    const book = await api(url, f.playerToken).post('/bookings', { courtId: f.courtId, sport: 'badminton', ...slot(12, 10) });
    const { id } = await book.json();
    expect(find(await (await get(dateOf(12))).json(), 12, 10)!.taken).toBe(true);
    await api(url, f.playerToken).post(`/bookings/${id}/cancel`, {});
    expect(find(await (await get(dateOf(12))).json(), 12, 10)!.taken).toBe(false);
  });

  it('shows a maintenance block as taken', async () => {
    const { startTime, endTime } = slot(13, 14);
    await sql`INSERT INTO bookings (court_id, profile_id, kind, status, start_time, end_time) VALUES (${f.courtId}, ${f.ownerId}, 'maintenance', 'confirmed', ${startTime}, ${endTime})`;
    expect(find(await (await get(dateOf(13))).json(), 13, 14)!.taken).toBe(true);
  });

  it('returns no slots on a day the court is closed', async () => {
    const date = dateOf(14);
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    await sql`DELETE FROM operating_hours WHERE court_id = ${f.courtId} AND weekday = ${weekday}`;
    try {
      expect((await (await get(date)).json()).slots).toEqual([]);
    } finally {
      await sql`INSERT INTO operating_hours (court_id, weekday, opens_at, closes_at, slot_minutes) VALUES (${f.courtId}, ${weekday}, '06:00', '22:00', 60)`;
    }
  });

  it('does not offer past slots', async () => {
    const yesterday = new Date(Date.now() - 86_400_000 + 330 * 60_000).toISOString().slice(0, 10);
    expect((await (await get(yesterday)).json()).slots).toEqual([]);
  });

  it('leaves a sport out of a slot that has no price for it', async () => {
    await sql`INSERT INTO court_sports (court_id, sport) VALUES (${f.courtId}, 'tennis')`;
    try {
      const body = await (await get(dateOf(15))).json();
      expect(body.slots[0].prices).toEqual([{ sport: 'badminton', pricePaise: PRICE_PAISE }]);
    } finally {
      await sql`DELETE FROM court_sports WHERE court_id = ${f.courtId} AND sport = 'tennis'`;
    }
  });

  it('returns 404 for an unknown court and for an unverified facility', async () => {
    expect((await get(dateOf(10), '00000000-0000-4000-8000-000000000000')).status).toBe(404);
    await sql`UPDATE facilities SET verification_status = 'pending' WHERE id = (SELECT facility_id FROM courts WHERE id = ${f.courtId})`;
    try {
      expect((await get(dateOf(10))).status).toBe(404);
    } finally {
      await sql`UPDATE facilities SET verification_status = 'verified' WHERE id = (SELECT facility_id FROM courts WHERE id = ${f.courtId})`;
    }
  });

  it('rejects a missing, malformed or impossible date, and a bad court id', async () => {
    expect((await api(url, f.playerToken).get(`/courts/${f.courtId}/slots`)).status).toBe(400);
    expect((await get('tomorrow')).status).toBe(400);
    expect((await get('2030-02-31')).status).toBe(400);
    expect((await get(dateOf(10), 'not-a-uuid')).status).toBe(400);
  });

  it('needs a login', async () => {
    expect((await api(url, undefined).get(`/courts/${f.courtId}/slots?date=${dateOf(10)}`)).status).toBe(401);
  });
});
