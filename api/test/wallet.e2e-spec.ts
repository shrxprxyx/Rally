import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { walletState } from './db-fixtures.js';
import { api, startApp } from './e2e-app.js';

const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let users: Awaited<ReturnType<typeof createAuthUser>>[] = [];

beforeAll(async () => {
  await runMigrations(databaseUrl);
  users = await Promise.all([createAuthUser(), createAuthUser(), createAuthUser()]);
  // The third user has a login but no profile yet.
  await sql`INSERT INTO profiles (id, role, name) VALUES (${users[0]!.id}, 'player', 'Wallet One'), (${users[1]!.id}, 'player', 'Wallet Two')`;
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  const ids = users.map((u) => u.id);
  await sql`DELETE FROM wallet_transactions WHERE wallet_id IN (SELECT id FROM wallets WHERE profile_id IN ${sql(ids)})`;
  await sql`DELETE FROM idempotency_keys WHERE profile_id IN ${sql(ids)}`;
  await sql`DELETE FROM wallets WHERE profile_id IN ${sql(ids)}`;
  await sql`DELETE FROM profiles WHERE id IN ${sql(ids)}`;
  await Promise.all(users.map((u) => u.remove()));
  await sql.end();
});

const one = () => api(url, users[0]!.token);
const two = () => api(url, users[1]!.token);

describe('GET /v1/me/wallet', () => {
  it('shows an empty wallet before any money arrives, labelled simulated', async () => {
    const res = await one().get('/me/wallet');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ simulated: true, balancePaise: 0, items: [], limit: 20, offset: 0 });
  });

  it('returns 401 without a login and 403 without a profile', async () => {
    expect((await api(url, undefined).get('/me/wallet')).status).toBe(401);
    expect((await api(url, users[2]!.token).get('/me/wallet')).status).toBe(403);
    expect((await api(url, users[2]!.token).post('/me/wallet/top-up', { amountPaise: 100 })).status).toBe(403);
  });
});

describe('POST /v1/me/wallet/top-up', () => {
  it('adds simulated money and records it in the history', async () => {
    const res = await two().post('/me/wallet/top-up', { amountPaise: 50_000 });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ simulated: true, balancePaise: 50_000 });

    const wallet = await (await two().get('/me/wallet')).json();
    expect(wallet.balancePaise).toBe(50_000);
    expect(wallet.items).toEqual([expect.objectContaining({ type: 'top_up', amountPaise: 50_000, bookingId: null })]);
  });

  it('adds the money once when a request is retried with the same Idempotency-Key', async () => {
    const headers = { 'idempotency-key': `key-${randomUUID()}` };
    const first = await one().post('/me/wallet/top-up', { amountPaise: 10_000 }, headers);
    const replay = await one().post('/me/wallet/top-up', { amountPaise: 10_000 }, headers);
    expect(await replay.json()).toEqual(await first.json());
    expect((await (await one().get('/me/wallet')).json()).balancePaise).toBe(10_000);
  });

  it('adds the money once when the same request arrives several times at once', async () => {
    const headers = { 'idempotency-key': `key-${randomUUID()}` };
    const before = (await (await one().get('/me/wallet')).json()).balancePaise;
    await Promise.all(Array.from({ length: 5 }, () => one().post('/me/wallet/top-up', { amountPaise: 7_000 }, headers)));
    expect((await (await one().get('/me/wallet')).json()).balancePaise).toBe(before + 7_000);
  });

  it('adds money each time when there is no key', async () => {
    const before = (await (await one().get('/me/wallet')).json()).balancePaise;
    await one().post('/me/wallet/top-up', { amountPaise: 100 });
    await one().post('/me/wallet/top-up', { amountPaise: 100 });
    expect((await (await one().get('/me/wallet')).json()).balancePaise).toBe(before + 200);
  });

  it.each([
    ['zero', { amountPaise: 0 }],
    ['a negative amount', { amountPaise: -5 }],
    ['a fraction of a paisa', { amountPaise: 10.5 }],
    ['more than the limit', { amountPaise: 1_000_001 }],
    ['no amount', {}],
  ])('returns 400 for %s', async (_label, body) => {
    expect((await one().post('/me/wallet/top-up', body)).status).toBe(400);
  });

  it('keeps the ledger equal to the balance', async () => {
    const state = await walletState(sql, users[0]!.id);
    expect(state.ledger).toBe(state.balance);
  });
});

describe('wallet history', () => {
  it('lists newest first with pagination', async () => {
    const all = await (await one().get('/me/wallet?limit=100')).json();
    const times = all.items.map((i: { createdAt: string }) => i.createdAt);
    expect(times).toEqual([...times].sort().reverse());

    const page = await (await one().get('/me/wallet?limit=2&offset=1')).json();
    expect(page).toMatchObject({ limit: 2, offset: 1 });
    expect(page.items.map((i: { id: string }) => i.id)).toEqual(all.items.slice(1, 3).map((i: { id: string }) => i.id));
    expect((await one().get('/me/wallet?limit=0')).status).toBe(400);
  });

  it('shows only the caller’s own entries', async () => {
    const ones = await (await one().get('/me/wallet?limit=100')).json();
    const twos = await (await two().get('/me/wallet?limit=100')).json();
    const oneIds = new Set(ones.items.map((i: { id: string }) => i.id));
    expect(twos.items.some((i: { id: string }) => oneIds.has(i.id))).toBe(false);
  });
});
