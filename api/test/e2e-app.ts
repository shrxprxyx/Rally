import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

// Starts the real app on a free port, so concurrent requests really are concurrent.
// `controllers` adds routes that exist only for a test, such as one limited to a role.
export async function startApp(controllers: Type<unknown>[] = []) {
  const mod = await Test.createTestingModule({ imports: [AppModule], controllers }).compile();
  const app: INestApplication = mod.createNestApplication();
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  return { app, url: await app.getUrl() };
}

// A 60-minute slot on a fixed future day, starting at `istHour` o'clock in Asia/Kolkata (UTC+5:30).
export function slot(day: number, istHour: number) {
  const start = new Date(Date.UTC(2031, 0, day, istHour) - 330 * 60_000);
  return { startTime: start.toISOString(), endTime: new Date(start.getTime() + 3_600_000).toISOString() };
}

// Test responses are JSON we assert on directly, so `json()` returns `any` rather than `unknown`.
const wrap = (res: Response) => ({
  status: res.status,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json: (): Promise<any> => res.json(),
});

export function api(url: string, token: string | undefined) {
  const headers = (extra: Record<string, string> = {}) => ({
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...extra,
  });
  return {
    post: (path: string, body: unknown, extra?: Record<string, string>) =>
      fetch(`${url}/v1${path}`, { method: 'POST', headers: headers(extra), body: JSON.stringify(body) }).then(wrap),
    put: (path: string, body: unknown) =>
      fetch(`${url}/v1${path}`, { method: 'PUT', headers: headers(), body: JSON.stringify(body) }).then(wrap),
    patch: (path: string, body: unknown) =>
      fetch(`${url}/v1${path}`, { method: 'PATCH', headers: headers(), body: JSON.stringify(body) }).then(wrap),
    delete: (path: string) => fetch(`${url}/v1${path}`, { method: 'DELETE', headers: headers() }).then((res) => ({ status: res.status })),
    get: (path: string) => fetch(`${url}/v1${path}`, { headers: headers() }).then(wrap),
  };
}
