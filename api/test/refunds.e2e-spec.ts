import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createFixtures, PRICE_PAISE, walletState } from './db-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// BKG-4: cancelling refunds by the policy. The exact boundaries (6h and 2h on the dot) are in refund-policy.spec.ts.
// Here a request takes a few milliseconds, so each case sits 5 minutes to either side of a boundary.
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

const player = () => api(url, f.playerToken);
const MINUTE = 60_000;

// A booking that starts `minutesAhead` from now. Inserted directly, because the API only books future slots on the
// hour grid. It lasts 10 minutes, so these test bookings never overlap each other. `paid` mimics the payment.
async function bookingStartingIn(minutesAhead: number, opts: { amountPaise?: number; status?: string; profileId?: string } = {}) {
  const start = new Date(Date.now() + minutesAhead * MINUTE);
  const [row] = await sql`
    INSERT INTO bookings (court_id, profile_id, kind, sport, status, start_time, end_time, amount_paise)
    VALUES (${f.courtId}, ${opts.profileId ?? f.playerId}, 'booking', 'badminton', ${opts.status ?? 'confirmed'}, ${start}, ${new Date(start.getTime() + 10 * MINUTE)}, ${opts.amountPaise ?? PRICE_PAISE})
    RETURNING id`;
  return row!.id as string;
}
const balance = async () => (await walletState(sql, f.playerId)).balance;
const refundRows = async (bookingId: string) =>
  (await sql`SELECT amount_paise::int AS amount FROM wallet_transactions WHERE booking_id = ${bookingId} AND type = 'refund'`) as unknown as { amount: number }[];

describe('POST /v1/bookings/:id/cancel, refund by time before the start', () => {
  it.each([
    ['6 hours 5 minutes before: all of it', 6 * 60 + 5, PRICE_PAISE],
    ['5 hours 55 minutes before: half', 5 * 60 + 55, PRICE_PAISE / 2],
    ['2 hours 5 minutes before: half', 2 * 60 + 5, PRICE_PAISE / 2],
    ['1 hour 55 minutes before: nothing', 1 * 60 + 55, 0],
    ['10 minutes before: nothing', 10, 0],
  ])('%s', async (_label, minutesAhead, expectedRefund) => {
    const id = await bookingStartingIn(minutesAhead);
    const before = await balance();

    const res = await player().post(`/bookings/${id}/cancel`, {});
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id, status: 'cancelled', amountPaise: PRICE_PAISE, refundPaise: expectedRefund });

    expect(await balance()).toBe(before + expectedRefund);
    expect((await refundRows(id)).map((r) => r.amount)).toEqual(expectedRefund > 0 ? [expectedRefund] : []);
    const [row] = await sql`SELECT status FROM bookings WHERE id = ${id}`;
    expect(row!.status).toBe('cancelled');
  });

  it('rounds a half refund of an odd amount down', async () => {
    const id = await bookingStartingIn(4 * 60, { amountPaise: 40_001 });
    expect((await (await player().post(`/bookings/${id}/cancel`, {})).json()).refundPaise).toBe(20_000);
  });

  it('cancels a booking that is waiting for approval', async () => {
    const id = await bookingStartingIn(24 * 60, { status: 'pending' });
    expect((await (await player().post(`/bookings/${id}/cancel`, {})).json())).toMatchObject({ status: 'cancelled', refundPaise: PRICE_PAISE });
  });

  it('cancels a free booking without a refund row', async () => {
    const id = await bookingStartingIn(24 * 60, { amountPaise: 0 });
    expect((await (await player().post(`/bookings/${id}/cancel`, {})).json())).toMatchObject({ status: 'cancelled', refundPaise: 0 });
    expect(await refundRows(id)).toEqual([]);
  });
});

describe('cancelling twice', () => {
  it('returns the same result and refunds once', async () => {
    const id = await bookingStartingIn(24 * 60);
    const before = await balance();
    const first = await (await player().post(`/bookings/${id}/cancel`, {})).json();
    const again = await player().post(`/bookings/${id}/cancel`, {});

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(first);
    expect(await balance()).toBe(before + PRICE_PAISE);
    expect(await refundRows(id)).toHaveLength(1);
  });

  it('refunds once when the cancels arrive at the same moment', async () => {
    const id = await bookingStartingIn(24 * 60);
    const before = await balance();
    const responses = await Promise.all(Array.from({ length: 5 }, () => player().post(`/bookings/${id}/cancel`, {})));

    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    const bodies = await Promise.all(responses.map((r) => r.json()));
    expect(new Set(bodies.map((b) => b.refundPaise))).toEqual(new Set([PRICE_PAISE]));
    expect(await balance()).toBe(before + PRICE_PAISE);
    expect(await refundRows(id)).toHaveLength(1);
  });
});

describe('who and what can be cancelled', () => {
  it("returns 404 for someone else's booking and leaves it alone", async () => {
    const id = await bookingStartingIn(24 * 60);
    expect((await api(url, other.playerToken).post(`/bookings/${id}/cancel`, {})).status).toBe(404);
    const [row] = await sql`SELECT status FROM bookings WHERE id = ${id}`;
    expect(row!.status).toBe('confirmed');
  });

  it('returns 404 for an unknown id, 400 for a malformed one and 401 without a login', async () => {
    expect((await player().post(`/bookings/${randomUUID()}/cancel`, {})).status).toBe(404);
    expect((await player().post('/bookings/not-a-uuid/cancel', {})).status).toBe(400);
    expect((await api(url, undefined).post(`/bookings/${randomUUID()}/cancel`, {})).status).toBe(401);
  });

  it('returns 422 once the booking has started', async () => {
    const id = await bookingStartingIn(-30);
    const before = await balance();
    const res = await player().post(`/bookings/${id}/cancel`, {});
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'BOOKING_STARTED' });
    expect(await balance()).toBe(before);
  });

  it.each(['completed', 'rejected', 'expired'])('returns 422 for a %s booking', async (status) => {
    const id = await bookingStartingIn(24 * 60, { status });
    const res = await player().post(`/bookings/${id}/cancel`, {});
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'BOOKING_NOT_CANCELLABLE' });
  });
});

describe('book, cancel, book again', () => {
  it('refunds in full, frees the slot, and keeps the ledger equal to the balance', async () => {
    const day = slot(25, 10);
    const body = { courtId: f.courtId, sport: 'badminton', ...day };
    const start = await balance();

    const booked = await (await player().post('/bookings', body)).json();
    expect(await balance()).toBe(start - PRICE_PAISE);
    expect((await (await player().post(`/bookings/${booked.id}/cancel`, {})).json()).refundPaise).toBe(PRICE_PAISE);
    expect(await balance()).toBe(start);

    expect((await player().post('/bookings', body)).status).toBe(201);
    const state = await walletState(sql, f.playerId);
    expect(state.ledger).toBe(state.balance);
  });
});
