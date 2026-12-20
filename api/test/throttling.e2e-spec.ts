import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuthUser } from './auth-fixtures.js';
import { api, startApp } from './e2e-app.js';

// NFR-9. Small limits so the test stays quick. They are read when the app starts, so set them first.
process.env.BOOKING_RATE_LIMIT = '3';
process.env.API_RATE_LIMIT = '5';

let app: INestApplication;
let url: string;
let users: Awaited<ReturnType<typeof createAuthUser>>[] = [];

beforeAll(async () => {
  users = await Promise.all([createAuthUser(), createAuthUser()]);
  ({ app, url } = await startApp());
});

afterAll(async () => {
  await app.close();
  await Promise.all(users.map((u) => u.remove()));
});

describe('rate limits', () => {
  it('returns 429 once a user passes the booking limit, and not for other users', async () => {
    const [first, second] = users.map((u) => api(url, u.token));
    // An empty body fails validation with 400, but the request still counts.
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await first!.post('/bookings', {})).status);
    expect(statuses).toEqual([400, 400, 400, 429]);

    const limited = await first!.post('/bookings', {});
    expect(await limited.json()).toMatchObject({ statusCode: 429 });
    expect((await second!.post('/bookings', {})).status).toBe(400);
  });

  it('applies the general limit to other routes', async () => {
    const client = api(url, users[1]!.token);
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await client.get('/me')).status);
    expect(statuses).toEqual([404, 404, 404, 404, 404, 429]);
  });
});
