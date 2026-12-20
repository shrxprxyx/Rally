import { Controller, Get, type INestApplication } from '@nestjs/common';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Roles } from '../src/common/decorators/roles.decorator.js';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { api, startApp } from './e2e-app.js';

// A route that exists only here, so the role guard is tested through the real global guards.
@Controller('probe')
class ProbeController {
  @Get('owner-only')
  @Roles('court_owner')
  ownerOnly() {
    return { ok: true };
  }
}

const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let owner: Awaited<ReturnType<typeof createAuthUser>>;
let player: Awaited<ReturnType<typeof createAuthUser>>;
let newcomer: Awaited<ReturnType<typeof createAuthUser>>;

beforeAll(async () => {
  await runMigrations(databaseUrl);
  [owner, player, newcomer] = await Promise.all([createAuthUser(), createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${owner.id}, 'court_owner', 'Test Owner'), (${player.id}, 'player', 'Test Player')`;
  ({ app, url } = await startApp([ProbeController]));
});

afterAll(async () => {
  await app.close();
  await sql`DELETE FROM profiles WHERE id IN (${owner.id}, ${player.id})`;
  await Promise.all([owner.remove(), player.remove(), newcomer.remove()]);
  await sql.end();
});

describe('login', () => {
  it('keeps /health public', async () => {
    expect((await api(url, undefined).get('/health')).status).toBe(200);
  });

  it.each([
    ['GET', '/me'],
    ['PATCH', '/me'],
    ['GET', '/bookings'],
    ['POST', '/bookings'],
    ['GET', '/probe/owner-only'],
  ])('returns 401 on %s %s without a token', async (method, path) => {
    const res = await fetch(`${url}/v1${path}`, { method, headers: { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : '{}' });
    expect(res.status).toBe(401);
  });

  it('returns 401 for a token that is not a valid login', async () => {
    expect((await api(url, 'not-a-token').get('/me')).status).toBe(401);
    const basic = await fetch(`${url}/v1/me`, { headers: { authorization: `Basic ${player.token}` } });
    expect(basic.status).toBe(401);
  });

  it('returns 401 for a token signed with someone else’s key', async () => {
    const { privateKey, publicKey } = await generateKeyPair('ES256');
    const kid = (await exportJWK(publicKey)).kid;
    const forged = await new SignJWT({ role: 'authenticated' })
      .setProtectedHeader({ alg: 'ES256', ...(kid && { kid }) })
      .setSubject(player.id)
      .setIssuer(`${process.env.SUPABASE_URL}/auth/v1`)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(privateKey);
    expect((await api(url, forged).get('/me')).status).toBe(401);
  });

  it('accepts a real token', async () => {
    // 404 means the request got past login and found no profile; it is not a 401.
    expect((await api(url, newcomer.token).get('/me')).status).toBe(404);
  });
});

describe('roles', () => {
  it('lets the right role in', async () => {
    expect((await api(url, owner.token).get('/probe/owner-only')).status).toBe(200);
  });

  it('returns 403 for the wrong role', async () => {
    expect((await api(url, player.token).get('/probe/owner-only')).status).toBe(403);
  });

  it('returns 403 for a user who has no profile yet', async () => {
    expect((await api(url, newcomer.token).get('/probe/owner-only')).status).toBe(403);
  });
});
