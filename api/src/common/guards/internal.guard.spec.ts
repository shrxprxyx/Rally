import type { ExecutionContext } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InternalGuard } from './internal.guard.js';

const SECRET = 'a-long-enough-secret';
const context = (header?: string) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ header: () => header }) }) }) as unknown as ExecutionContext;

function withEnv(secret: string | undefined) {
  vi.stubEnv('DATABASE_URL', 'postgres://x');
  vi.stubEnv('SUPABASE_URL', 'http://localhost:54321');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'key');
  vi.stubEnv('INTERNAL_TICK_SECRET', secret as string);
}

afterEach(() => vi.unstubAllEnvs());

describe('InternalGuard', () => {
  it('lets the right secret in', () => {
    withEnv(SECRET);
    expect(new InternalGuard().canActivate(context(SECRET))).toBe(true);
  });

  it.each([['a missing header', undefined], ['a wrong secret', 'not-the-secret-at-all'], ['a prefix of the secret', SECRET.slice(0, 5)], ['an empty header', '']])(
    'refuses %s',
    (_label, header) => {
      withEnv(SECRET);
      expect(() => new InternalGuard().canActivate(context(header))).toThrow('Missing or invalid secret');
    },
  );

  it('refuses everyone when no secret is configured, even an empty one', () => {
    vi.stubEnv('DATABASE_URL', 'postgres://x');
    vi.stubEnv('SUPABASE_URL', 'http://localhost:54321');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'key');
    vi.stubEnv('INTERNAL_TICK_SECRET', undefined as unknown as string);
    expect(() => new InternalGuard().canActivate(context('anything'))).toThrow('Missing or invalid secret');
    expect(() => new InternalGuard().canActivate(context(''))).toThrow('Missing or invalid secret');
  });
});
