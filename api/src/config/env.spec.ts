import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const base = { DATABASE_URL: 'postgres://x', SUPABASE_URL: 'http://localhost:54321', SUPABASE_SERVICE_ROLE_KEY: 'key' };

describe('loadEnv: INTERNAL_TICK_SECRET', () => {
  it('is optional, and an empty value (as .env.example ships it) counts as not set', () => {
    expect(loadEnv(base).INTERNAL_TICK_SECRET).toBeUndefined();
    expect(loadEnv({ ...base, INTERNAL_TICK_SECRET: '' }).INTERNAL_TICK_SECRET).toBeUndefined();
  });

  it('accepts a long enough secret and refuses a short one', () => {
    expect(loadEnv({ ...base, INTERNAL_TICK_SECRET: 'a-secret-of-16-chars' }).INTERNAL_TICK_SECRET).toBe('a-secret-of-16-chars');
    expect(() => loadEnv({ ...base, INTERNAL_TICK_SECRET: 'short' })).toThrow('INTERNAL_TICK_SECRET');
  });
});
