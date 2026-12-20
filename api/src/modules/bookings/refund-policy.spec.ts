import { describe, expect, it } from 'vitest';
import { refundAmount } from './refund-policy.js';

const HOUR = 3_600_000;
const MINUTE = 60_000;
const start = new Date('2031-01-10T10:00:00Z');
const cancelAt = (msBefore: number) => new Date(start.getTime() - msBefore);
const player = (msBefore: number, amountPaise = 40_000) =>
  refundAmount({ startTime: start, cancelledAt: cancelAt(msBefore), cancelledBy: 'player', amountPaise });

describe('refundAmount, player cancels', () => {
  it('refunds everything more than 6 hours before', () => {
    expect(player(6 * HOUR + 1)).toBe(40_000);
    expect(player(48 * HOUR)).toBe(40_000);
  });

  it('refunds half at exactly 6 hours', () => {
    expect(player(6 * HOUR)).toBe(20_000);
  });

  it('refunds half between 2 and 6 hours', () => {
    expect(player(6 * HOUR - 1)).toBe(20_000);
    expect(player(4 * HOUR)).toBe(20_000);
    expect(player(2 * HOUR + 1)).toBe(20_000);
  });

  it('refunds half at exactly 2 hours', () => {
    expect(player(2 * HOUR)).toBe(20_000);
  });

  it('refunds nothing under 2 hours', () => {
    expect(player(2 * HOUR - 1)).toBe(0);
    expect(player(30 * MINUTE)).toBe(0);
    expect(player(0)).toBe(0);
  });

  it('refunds nothing after the start', () => {
    expect(player(-HOUR)).toBe(0);
  });

  it('rounds a half refund of an odd amount down', () => {
    expect(player(4 * HOUR, 40_001)).toBe(20_000);
    expect(player(4 * HOUR, 1)).toBe(0);
  });

  it('refunds nothing for a free booking', () => {
    expect(player(48 * HOUR, 0)).toBe(0);
  });
});

describe('refundAmount, owner cancels or rejects', () => {
  it.each([[48 * HOUR], [4 * HOUR], [HOUR], [0], [-HOUR]])('refunds everything at %i ms before the start', (msBefore) => {
    expect(refundAmount({ startTime: start, cancelledAt: cancelAt(msBefore), cancelledBy: 'owner', amountPaise: 40_001 })).toBe(40_001);
  });
});
