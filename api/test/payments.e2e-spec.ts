import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createFixtures, PRICE_PAISE, STARTING_BALANCE_PAISE, walletState } from './db-fixtures.js';
import { api, slot, startApp } from './e2e-app.js';

// BKG-5: a booking is paid from the simulated wallet, in the same transaction as the booking itself.
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let f: Awaited<ReturnType<typeof createFixtures>>;
// A second player whose balance the tests overwrite directly. That breaks the ledger sum on purpose,
// so it never shares a wallet with `f`, whose ledger must stay exact.
let poor: Awaited<ReturnType<typeof createFixtures>>;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  f = await createFixtures(sql);
  poor = await createFixtures(sql);
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  await f.cleanup();
  await poor.cleanup();
  await sql.end();
});

const body = (day: number, hour: number) => ({ courtId: f.courtId, sport: 'badminton', ...slot(day, hour) });
const player = () => api(url, f.playerToken);
const balance = async () => (await walletState(sql, f.playerId)).balance;
const poorBody = (day: number, hour: number) => ({ courtId: poor.courtId, sport: 'badminton', ...slot(day, hour) });
const poorPlayer = () => api(url, poor.playerToken);
const poorBalance = async () => (await walletState(sql, poor.playerId)).balance;
const setPoorBalance = (paise: number) => sql`UPDATE wallets SET balance_paise = ${paise} WHERE profile_id = ${poor.playerId}`;
const payments = async () => {
  const rows = await sql`SELECT t.amount_paise::int AS amount, t.booking_id FROM wallet_transactions t JOIN wallets w ON w.id = t.wallet_id
                          WHERE w.profile_id = ${f.playerId} AND t.type = 'payment'`;
  return rows as unknown as { amount: number; booking_id: string }[];
};

describe('paying for a booking', () => {
  it('debits the slot price once and records the amount on the booking', async () => {
    const before = await balance();
    const res = await player().post('/bookings', body(1, 10));
    expect(res.status).toBe(201);
    const booking = await res.json();

    expect(booking.amountPaise).toBe(PRICE_PAISE);
    expect(await balance()).toBe(before - PRICE_PAISE);
    expect((await payments()).filter((p) => p.booking_id === booking.id)).toEqual([{ amount: PRICE_PAISE, booking_id: booking.id }]);
  });

  it('debits once when the request is retried with the same Idempotency-Key', async () => {
    const headers = { 'idempotency-key': `key-${randomUUID()}` };
    const before = await balance();
    const first = await player().post('/bookings', body(2, 10), headers);
    const replay = await player().post('/bookings', body(2, 10), headers);
    expect([first.status, replay.status]).toEqual([201, 201]);
    expect(await balance()).toBe(before - PRICE_PAISE);
  });

  it('debits once when the same request races itself', async () => {
    const headers = { 'idempotency-key': `key-${randomUUID()}` };
    const before = await balance();
    await Promise.all(Array.from({ length: 5 }, () => player().post('/bookings', body(3, 10), headers)));
    expect(await balance()).toBe(before - PRICE_PAISE);
  });

  it('charges a pending booking too, because it holds the slot', async () => {
    await sql`UPDATE courts SET requires_approval = true WHERE id = ${f.courtId}`;
    try {
      const before = await balance();
      expect((await player().post('/bookings', body(4, 10))).status).toBe(201);
      expect(await balance()).toBe(before - PRICE_PAISE);
    } finally {
      await sql`UPDATE courts SET requires_approval = false WHERE id = ${f.courtId}`;
    }
  });
});

describe('a booking that fails', () => {
  it('leaves the balance unchanged when the slot is taken (409)', async () => {
    expect((await player().post('/bookings', body(5, 10))).status).toBe(201);
    const before = await balance();
    const ledgerRows = (await payments()).length;

    const res = await player().post('/bookings', body(5, 10));
    expect(res.status).toBe(409);
    expect(await balance()).toBe(before);
    expect((await payments()).length).toBe(ledgerRows);
  });

  it('returns 422 INSUFFICIENT_BALANCE and creates no booking when the wallet is too low', async () => {
    await setPoorBalance(PRICE_PAISE - 1);
    const res = await poorPlayer().post('/bookings', poorBody(6, 10));
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'INSUFFICIENT_BALANCE' });
    expect(await poorBalance()).toBe(PRICE_PAISE - 1);
    const rows = await sql`SELECT 1 FROM bookings WHERE court_id = ${poor.courtId} AND start_time = ${slot(6, 10).startTime}`;
    expect(rows).toHaveLength(0);
  });

  it('allows a booking that uses the last paisa of the balance', async () => {
    await setPoorBalance(PRICE_PAISE);
    expect((await poorPlayer().post('/bookings', poorBody(7, 10))).status).toBe(201);
    expect(await poorBalance()).toBe(0);
  });

  it('does not keep the slot after a low-balance failure, so another player can still book it', async () => {
    await setPoorBalance(0);
    expect((await poorPlayer().post('/bookings', poorBody(8, 10))).status).toBe(422);
    await setPoorBalance(STARTING_BALANCE_PAISE);
    expect((await poorPlayer().post('/bookings', poorBody(8, 10))).status).toBe(201);
  });

  it('returns 422 PRICE_NOT_SET for a slot with no price, and charges nothing', async () => {
    await sql`DELETE FROM price_rules WHERE court_id = ${f.courtId} AND weekday = 3`;
    const before = await balance();
    // 2031-01-08 is a Wednesday (weekday 3).
    const res = await player().post('/bookings', body(8, 12));
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: 'PRICE_NOT_SET' });
    expect(await balance()).toBe(before);
  });
});

describe('the ledger', () => {
  it('always adds up to the balance after a mix of bookings and cancels', async () => {
    const created: { id: string }[] = [];
    for (const hour of [10, 11, 12, 13, 14, 15]) created.push(await (await player().post('/bookings', body(20, hour))).json());
    for (const booking of created.slice(0, 4)) expect((await player().post(`/bookings/${booking.id}/cancel`, {})).status).toBe(200);
    await player().post('/bookings', body(20, 10)); // free again after the cancel

    const state = await walletState(sql, f.playerId);
    expect(state.ledger).toBe(state.balance);
  });
});
