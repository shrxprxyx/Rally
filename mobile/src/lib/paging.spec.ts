import { describe, expect, it } from 'vitest';
import { nextOffset } from './paging';

const page = (count: number, limit: number, offset: number) => ({ items: Array.from({ length: count }, () => ({})), limit, offset });

describe('nextOffset', () => {
  it('points at the next page when this one is full', () => {
    expect(nextOffset(page(20, 20, 0))).toBe(20);
    expect(nextOffset(page(20, 20, 20))).toBe(40);
  });

  it('stops when a page comes back short or empty', () => {
    expect(nextOffset(page(19, 20, 0))).toBeUndefined();
    expect(nextOffset(page(0, 20, 40))).toBeUndefined();
  });
});
