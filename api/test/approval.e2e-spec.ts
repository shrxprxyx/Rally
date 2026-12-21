import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { createFixtures, PRICE_PAISE, STARTING_BALANCE_PAISE, walletState } from './db-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// OWN-8: approval mode. The wallet is debited when the player asks, and refunded in full if the owner says no.
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let f: Awaited<ReturnType<typeof createFixtures>>;
let ana: Awaited<ReturnType<typeof createAuthUser>>;
let ben: Awaited<ReturnType<typeof createAuthUser>>;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  f = await createFixtures(sql);
  [ana, ben] = await Promise.all([createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${ana.id}, 'court_owner', 'Ana'), (${ben.id}, 'court_owner', 'Ben')`;
  // Hand the fixture facility to Ana, who can sign in.
  await sql`UPDATE facilities SET owner_id = ${ana.id} WHERE id = (SELECT facility_id FROM courts WHERE id = ${f.courtId})`;
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  await f.cleanup();
  await sql`DELETE FROM profiles WHERE id IN (${ana.id}, ${ben.id})`;
  await sql.end();
  await Promise.all([ana.remove(), ben.remove()]);
});

const owner = () => api(url, ana.token);
const player = () => api(url, f.playerToken);
const setApproval = (on: boolean) => owner().patch(`/owner/courts/${f.courtId}`, { requiresApproval: on });
const status = async (id: string) => ((await sql`SELECT status FROM bookings WHERE id = ${id}`)[0] as { status: string }).status;
const wallet = () => walletState(sql, f.playerId);

// A fresh pending booking: the player asks on an approval court.
async function request(day: number, hour: number) {
  await setApproval(true);
  const res = await player().post('/bookings', { courtId: f.courtId, sport: 'badminton', ...slot(day, hour) });
  expect(res.status).toBe(201);
  const booking = await res.json();
  expect(booking.status).toBe('pending');
  return booking.id as string;
}

describe('approval switch', () => {
  it('lets the owner turn approval on and off, and still refuses unknown fields', async () => {
    const on = await setApproval(true);
    expect(on.status).toBe(200);
    expect((await on.json()).requiresApproval).toBe(true);
    expect((await (await setApproval(false)).json()).requiresApproval).toBe(false);
    expect((await owner().patch(`/owner/courts/${f.courtId}`, { requiresApproval: 'yes' })).status).toBe(400);
    expect((await owner().patch(`/owner/courts/${f.courtId}`, { verified: true })).status).toBe(400);
  });

  it('does not change bookings that already exist', async () => {
    const id = await request(30, 10);
    await setApproval(false);
    expect(await status(id)).toBe('pending');
  });

  it('shows the setting to players on the court detail', async () => {
    await setApproval(true);
    expect((await (await player().get(`/courts/${f.courtId}`)).json()).requiresApproval).toBe(true);
  });
});

describe('a booking on an approval court', () => {
  it('holds the slot and takes the money while it waits', async () => {
    const before = (await wallet()).balance;
    const id = await request(31, 10);
    expect((await wallet()).balance).toBe(before - PRICE_PAISE);
    const slots = await (await player().get(`/courts/${f.courtId}/slots?date=${new Date(Date.parse(slot(31, 12).startTime) + 330 * 60_000).toISOString().slice(0, 10)}`)).json();
    expect(slots.slots.find((s: { startTime: string }) => s.startTime === slot(31, 10).startTime).taken).toBe(true);
    expect(await status(id)).toBe('pending');
  });
});

describe('POST /v1/owner/bookings/:id/approve', () => {
  it('confirms a waiting booking and keeps the money', async () => {
    const id = await request(32, 10);
    const before = await wallet();
    const res = await owner().post(`/owner/bookings/${id}/approve`, {});
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id, status: 'confirmed', refundPaise: 0 });
    expect(await status(id)).toBe('confirmed');
    expect(await wallet()).toEqual(before);
  });

  it('refuses anything that is not waiting, with a clear code', async () => {
    const id = await request(33, 10);
    await owner().post(`/owner/bookings/${id}/approve`, {});
    const again = await owner().post(`/owner/bookings/${id}/approve`, {});
    expect(again.status).toBe(422);
    expect(await again.json()).toMatchObject({ code: 'BOOKING_NOT_PENDING' });

    const expired = await request(34, 10);
    await sql`UPDATE bookings SET status = 'expired' WHERE id = ${expired}`;
    expect((await owner().post(`/owner/bookings/${expired}/approve`, {})).status).toBe(422);
  });

  it('refuses a booking whose time has already started', async () => {
    const start = new Date(Date.now() - 30 * 60_000);
    const [row] = await sql`INSERT INTO bookings (court_id, profile_id, kind, sport, status, start_time, end_time, amount_paise)
      VALUES (${f.courtId}, ${f.playerId}, 'booking', 'badminton', 'pending', ${start}, ${new Date(start.getTime() + 3_600_000)}, 0) RETURNING id`;
    const res = await owner().post(`/owner/bookings/${row!.id}/approve`, {});
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'BOOKING_STARTED' });
  });
});

describe('POST /v1/owner/bookings/:id/reject', () => {
  it('rejects a waiting booking, refunds everything and frees the slot', async () => {
    const start = (await wallet()).balance;
    const id = await request(35, 10);
    const res = await owner().post(`/owner/bookings/${id}/reject`, {});
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id, status: 'rejected', refundPaise: PRICE_PAISE });
    expect(await status(id)).toBe('rejected');
    const after = await wallet();
    expect(after.balance).toBe(start);
    expect(after.balance).toBe(after.ledger);
    // Free again: another booking of the same slot is accepted.
    expect((await player().post('/bookings', { courtId: f.courtId, sport: 'badminton', ...slot(35, 10) })).status).toBe(201);
  });

  it('refunds once, however many times or at once it is called', async () => {
    const id = await request(36, 10);
    const start = await wallet();
    const results = await Promise.all([1, 2, 3].map(() => owner().post(`/owner/bookings/${id}/reject`, {})));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    const bodies = await Promise.all(results.map((r) => r.json()));
    expect(bodies.every((b) => b.status === 'rejected' && b.refundPaise === PRICE_PAISE)).toBe(true);
    const after = await wallet();
    expect(after.balance).toBe(start.balance + PRICE_PAISE);
    expect(after.balance).toBe(after.ledger);
    const [{ n }] = (await sql`SELECT count(*)::int AS n FROM wallet_transactions WHERE booking_id = ${id} AND type = 'refund'`) as unknown as [{ n: number }];
    expect(n).toBe(1);
  });

  it('refuses a booking that is not waiting', async () => {
    const id = await request(37, 10);
    await owner().post(`/owner/bookings/${id}/approve`, {});
    const res = await owner().post(`/owner/bookings/${id}/reject`, {});
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'BOOKING_NOT_PENDING' });
    expect(await status(id)).toBe('confirmed');
  });
});

describe('who may approve or reject', () => {
  it("is 403 for another owner and changes nothing, 404 for an unknown id or a maintenance block", async () => {
    const id = await request(38, 10);
    const before = await wallet();
    for (const action of ['approve', 'reject']) {
      expect((await api(url, ben.token).post(`/owner/bookings/${id}/${action}`, {})).status).toBe(403);
      expect((await owner().post(`/owner/bookings/00000000-0000-4000-8000-000000000000/${action}`, {})).status).toBe(404);
      expect((await owner().post(`/owner/bookings/not-a-uuid/${action}`, {})).status).toBe(400);
    }
    const block = slot(39, 10);
    const [row] = await sql`INSERT INTO bookings (court_id, profile_id, kind, status, start_time, end_time) VALUES (${f.courtId}, ${ana.id}, 'maintenance', 'confirmed', ${block.startTime}, ${block.endTime}) RETURNING id`;
    expect((await owner().post(`/owner/bookings/${row!.id}/reject`, {})).status).toBe(404);
    expect(await status(id)).toBe('pending');
    expect(await wallet()).toEqual(before);
    expect(before.balance).toBeLessThan(STARTING_BALANCE_PAISE);
  });

  it('is for logged-in owners only', async () => {
    const id = await request(40, 10);
    expect((await player().post(`/owner/bookings/${id}/approve`, {})).status).toBe(403);
    expect((await api(url, undefined).post(`/owner/bookings/${id}/reject`, {})).status).toBe(401);
  });
});

describe('POST /v1/owner/bookings/:id/cancel', () => {
  // A confirmed booking: the player asks on a court without approval, so it is confirmed at once.
  async function confirmed(day: number, hour: number) {
    await setApproval(false);
    const res = await player().post('/bookings', { courtId: f.courtId, sport: 'badminton', ...slot(day, hour) });
    expect(res.status).toBe(201);
    const booking = await res.json();
    expect(booking.status).toBe('confirmed');
    return booking.id as string;
  }

  it('cancels a confirmed booking, refunds everything and frees the slot', async () => {
    const start = (await wallet()).balance;
    const id = await confirmed(41, 10);
    const res = await owner().post(`/owner/bookings/${id}/cancel`, {});
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id, status: 'cancelled', refundPaise: PRICE_PAISE });
    expect(await status(id)).toBe('cancelled');
    const after = await wallet();
    expect(after.balance).toBe(start);
    expect(after.balance).toBe(after.ledger);
    expect((await player().post('/bookings', { courtId: f.courtId, sport: 'badminton', ...slot(41, 10) })).status).toBe(201);
  });

  it('refunds in full even when the start is less than two hours away', async () => {
    const start = new Date(Date.now() + 30 * 60_000);
    const [row] = await sql`INSERT INTO bookings (court_id, profile_id, kind, sport, status, start_time, end_time, amount_paise)
      VALUES (${f.courtId}, ${f.playerId}, 'booking', 'badminton', 'confirmed', ${start}, ${new Date(start.getTime() + 3_600_000)}, 0) RETURNING id`;
    // No money moved for this row, so only the status and the refund amount are checked.
    expect(await (await owner().post(`/owner/bookings/${row!.id}/cancel`, {})).json()).toMatchObject({ status: 'cancelled', refundPaise: 0 });
    const paid = await confirmed(42, 10);
    await sql`UPDATE bookings SET start_time = now() + interval '30 minutes', end_time = now() + interval '90 minutes' WHERE id = ${paid}`;
    expect(await (await owner().post(`/owner/bookings/${paid}/cancel`, {})).json()).toMatchObject({ refundPaise: PRICE_PAISE });
  });

  it('refunds once, however many times or at once it is called', async () => {
    const id = await confirmed(43, 10);
    const start = await wallet();
    const results = await Promise.all([1, 2, 3].map(() => owner().post(`/owner/bookings/${id}/cancel`, {})));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    const bodies = await Promise.all(results.map((r) => r.json()));
    expect(bodies.every((b) => b.status === 'cancelled' && b.refundPaise === PRICE_PAISE)).toBe(true);
    const after = await wallet();
    expect(after.balance).toBe(start.balance + PRICE_PAISE);
    expect(after.balance).toBe(after.ledger);
    const [{ n }] = (await sql`SELECT count(*)::int AS n FROM wallet_transactions WHERE booking_id = ${id} AND type = 'refund'`) as unknown as [{ n: number }];
    expect(n).toBe(1);
  });

  it('changes nothing when the player already cancelled', async () => {
    const id = await confirmed(44, 10);
    await player().post(`/bookings/${id}/cancel`, {});
    const before = await wallet();
    const res = await owner().post(`/owner/bookings/${id}/cancel`, {});
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'cancelled', refundPaise: PRICE_PAISE });
    expect(await wallet()).toEqual(before);
  });

  it('refuses a booking that is waiting, rejected, expired or already started', async () => {
    const waiting = await request(45, 10);
    const refused = await owner().post(`/owner/bookings/${waiting}/cancel`, {});
    expect(refused.status).toBe(422);
    expect(await refused.json()).toMatchObject({ code: 'BOOKING_NOT_CANCELLABLE' });
    expect(await status(waiting)).toBe('pending');

    await sql`UPDATE bookings SET status = 'expired' WHERE id = ${waiting}`;
    expect((await owner().post(`/owner/bookings/${waiting}/cancel`, {})).status).toBe(422);

    const started = await confirmed(46, 10);
    await sql`UPDATE bookings SET start_time = now() - interval '3 hours', end_time = now() - interval '2 hours' WHERE id = ${started}`;
    const late = await owner().post(`/owner/bookings/${started}/cancel`, {});
    expect(late.status).toBe(422);
    expect(await late.json()).toMatchObject({ code: 'BOOKING_STARTED' });
    expect(await status(started)).toBe('confirmed');
  });

  it("is 403 for another owner, 404 for an unknown id or a block, and for logged-in owners only", async () => {
    const id = await confirmed(47, 10);
    const before = await wallet();
    expect((await api(url, ben.token).post(`/owner/bookings/${id}/cancel`, {})).status).toBe(403);
    expect((await owner().post('/owner/bookings/00000000-0000-4000-8000-000000000000/cancel', {})).status).toBe(404);
    const block = slot(48, 10);
    const [row] = await sql`INSERT INTO bookings (court_id, profile_id, kind, status, start_time, end_time) VALUES (${f.courtId}, ${ana.id}, 'maintenance', 'confirmed', ${block.startTime}, ${block.endTime}) RETURNING id`;
    expect((await owner().post(`/owner/bookings/${row!.id}/cancel`, {})).status).toBe(404);
    expect((await player().post(`/owner/bookings/${id}/cancel`, {})).status).toBe(403);
    expect((await api(url, undefined).post(`/owner/bookings/${id}/cancel`, {})).status).toBe(401);
    expect(await status(id)).toBe('confirmed');
    expect(await wallet()).toEqual(before);
  });
});
