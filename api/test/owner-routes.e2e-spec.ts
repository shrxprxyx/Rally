import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ModulesContainer } from '@nestjs/core';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createAuthUser } from './auth-fixtures.js';
import { api, startApp } from './e2e-app.js';

// NFR-6 for every owner route, including ones added later. The routes are read from the running app, so a new
// `/owner/*` route is checked automatically. If its path has a shape this test does not know, the test fails
// on purpose: teach `pathFor()` how to build a request for it, so it cannot ship unchecked.
const METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD'];
const databaseUrl = process.env.DATABASE_URL!;
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let app: INestApplication;
let url: string;
let ana: Awaited<ReturnType<typeof createAuthUser>>;
let ben: Awaited<ReturnType<typeof createAuthUser>>;
let player: Awaited<ReturnType<typeof createAuthUser>>;
let facilityId: string;
let courtId: string;
let bookingId: string;

type Route = { method: string; path: string };

// Every route of every controller in the app, as `METHOD /full/path/with/:params`.
function allRoutes(): Route[] {
  const routes: Route[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const { metatype } of module.controllers.values()) {
      if (!metatype) continue;
      const base = String(Reflect.getMetadata(PATH_METADATA, metatype) ?? '');
      for (const name of Object.getOwnPropertyNames(metatype.prototype)) {
        const handler = metatype.prototype[name] as object;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
        if (method === undefined) continue;
        const sub = String(Reflect.getMetadata(PATH_METADATA, handler) ?? '');
        const parts = `${base}/${sub}`.split('/').filter(Boolean);
        routes.push({ method: METHODS[method]!, path: `/${parts.join('/')}` });
      }
    }
  }
  return routes;
}

// A real URL for a route. `:id` is Ana's facility or court, and any other parameter is a random id.
function pathFor(route: Route) {
  const withIds = (id: string) => route.path.replace(/:id\b/, id).replace(/:\w+/g, () => randomUUID());
  if (route.path.startsWith('/owner/facilities/:id')) return withIds(facilityId);
  if (route.path.startsWith('/owner/courts/:id')) return withIds(courtId);
  if (route.path.startsWith('/owner/bookings/:id')) return withIds(bookingId);
  if (!route.path.includes(':')) return route.path;
  throw new Error(`Unknown owner route shape: ${route.method} ${route.path}. Teach pathFor() in owner-routes.e2e-spec.ts about it.`);
}

const call = (route: Route, token: string | undefined) =>
  fetch(`${url}/v1${pathFor(route)}`, {
    method: route.method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: route.method === 'GET' || route.method === 'DELETE' ? undefined : '{}',
  });

beforeAll(async () => {
  await runMigrations(databaseUrl);
  [ana, ben, player] = await Promise.all([createAuthUser(), createAuthUser(), createAuthUser()]);
  await sql`INSERT INTO profiles (id, role, name) VALUES (${ana.id}, 'court_owner', 'Route Ana'), (${ben.id}, 'court_owner', 'Route Ben'), (${player.id}, 'player', 'Route Player')`;
  ({ app, url } = await startApp());
  facilityId = (await (await api(url, ana.token).post('/owner/facilities', { name: 'Route Hub', address: 'Main Road', location: { lat: 12.9, lng: 77.6 } })).json()).id;
  courtId = (await (await api(url, ana.token).post(`/owner/facilities/${facilityId}/courts`, { name: 'Court', sports: ['tennis'] })).json()).id;
  // A waiting booking of Ana's court, so the booking routes have something real to refuse Ben.
  const start = new Date(Date.now() + 7 * 86_400_000);
  const [booking] = await sql`INSERT INTO bookings (court_id, profile_id, kind, sport, status, start_time, end_time, amount_paise)
                              VALUES (${courtId}, ${player.id}, 'booking', 'tennis', 'pending', ${start}, ${new Date(start.getTime() + 3_600_000)}, 0) RETURNING id`;
  bookingId = booking!.id;
});

afterAll(async () => {
  await app.close();
  await sql`DELETE FROM bookings WHERE court_id = ${courtId}`;
  await sql`DELETE FROM court_sports WHERE court_id = ${courtId}`;
  await sql`DELETE FROM courts WHERE id = ${courtId}`;
  await sql`DELETE FROM facilities WHERE id = ${facilityId}`;
  await sql`DELETE FROM profiles WHERE id IN (${ana.id}, ${ben.id}, ${player.id})`;
  await Promise.all([ana.remove(), ben.remove(), player.remove()]);
  await sql.end();
});

describe('every /owner route', () => {
  it('is found in the app, so the checks below are not empty', () => {
    const owner = allRoutes().filter((r) => r.path.startsWith('/owner'));
    expect(owner.length).toBeGreaterThanOrEqual(16);
    expect(owner).toContainEqual({ method: 'POST', path: '/owner/facilities' });
    expect(owner).toContainEqual({ method: 'DELETE', path: '/owner/courts/:id/images/:imageId' });
  });

  it('returns 401 without a login', async () => {
    for (const route of allRoutes().filter((r) => r.path.startsWith('/owner'))) {
      expect(`${route.method} ${route.path} -> ${(await call(route, undefined)).status}`).toBe(`${route.method} ${route.path} -> 401`);
    }
  });

  it('returns 403 to a player', async () => {
    for (const route of allRoutes().filter((r) => r.path.startsWith('/owner'))) {
      expect(`${route.method} ${route.path} -> ${(await call(route, player.token)).status}`).toBe(`${route.method} ${route.path} -> 403`);
    }
  });

  it('returns 403 to another owner on every route that takes an id', async () => {
    const withId = allRoutes().filter((r) => r.path.startsWith('/owner') && r.path.includes(':id'));
    expect(withId.length).toBeGreaterThanOrEqual(14);
    for (const route of withId) {
      expect(`${route.method} ${route.path} -> ${(await call(route, ben.token)).status}`).toBe(`${route.method} ${route.path} -> 403`);
    }
  });

  it('changed nothing along the way', async () => {
    const [court] = await sql`SELECT (SELECT count(*)::int FROM courts WHERE facility_id = ${facilityId}) AS courts, (SELECT name FROM facilities WHERE id = ${facilityId}) AS name`;
    expect(court).toEqual({ courts: 1, name: 'Route Hub' });
    const [booking] = await sql`SELECT status FROM bookings WHERE id = ${bookingId}`;
    expect(booking).toEqual({ status: 'pending' });
  });
});
