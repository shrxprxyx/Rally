import { describe, expect, it } from 'vitest';
import { idempotencyKeySchema } from '@rally/shared';
import { createKeyHolder, newIdempotencyKey } from './idempotency';

describe('newIdempotencyKey', () => {
  it('is a key the API accepts, and differs every time', () => {
    const keys = new Set(Array.from({ length: 500 }, () => newIdempotencyKey()));
    expect(keys.size).toBe(500);
    for (const key of keys) expect(idempotencyKeySchema.safeParse(key).success).toBe(true);
  });
});

describe('createKeyHolder', () => {
  const counter = () => {
    let n = 0;
    return () => `key-${++n}-padding`;
  };

  it('keeps the key for the same request, so a retry cannot pay twice', () => {
    const holder = createKeyHolder(counter());
    const first = holder.keyFor('top-up 50000');
    expect(holder.keyFor('top-up 50000')).toBe(first);
    expect(holder.keyFor('top-up 50000')).toBe(first);
  });

  it('gives a different request its own key, never the old one', () => {
    const holder = createKeyHolder(counter());
    const first = holder.keyFor('top-up 50000');
    const other = holder.keyFor('top-up 200000');
    expect(other).not.toBe(first);
    // Going back to the first request is a new attempt too: the old key may already have been used for the first one.
    expect(holder.keyFor('top-up 50000')).not.toBe(first);
  });

  it('gives a fresh key after a success has released it', () => {
    const holder = createKeyHolder(counter());
    const first = holder.keyFor('top-up 50000');
    holder.release();
    expect(holder.keyFor('top-up 50000')).not.toBe(first);
  });
});
