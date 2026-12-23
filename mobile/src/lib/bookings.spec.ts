import { describe, expect, it } from 'vitest';
import type { BookingItem } from './bookings';
import { canCancel, cancelledMessage, isUpcoming, refundIfCancelled, refundReason, splitBookings, statusBadge } from './bookings';

const HOUR = 3_600_000;
const now = new Date('2031-01-10T10:00:00Z');
const at = (hours: number) => new Date(now.getTime() + hours * HOUR).toISOString();
const booking = (over: Partial<BookingItem> & { startsIn?: number }): BookingItem => ({
  id: 'b1',
  courtId: 'c1',
  courtName: 'Court 1',
  sport: 'badminton',
  status: 'confirmed',
  startTime: at(over.startsIn ?? 24),
  endTime: at((over.startsIn ?? 24) + 1),
  amountPaise: 40_000,
  createdAt: at(-1),
  ...over,
});

describe('upcoming and past', () => {
  it('a live booking is upcoming until it ends', () => {
    expect(isUpcoming(booking({ startsIn: 2 }), now)).toBe(true);
    expect(isUpcoming(booking({ startsIn: -0.5 }), now)).toBe(true);
    expect(isUpcoming(booking({ startsIn: -2 }), now)).toBe(false);
  });
  it('a cancelled, declined or expired booking is past at once', () => {
    for (const status of ['cancelled', 'rejected', 'expired', 'completed'] as const) expect(isUpcoming(booking({ status }), now)).toBe(false);
  });
  it('a booking waiting for the owner is upcoming', () => expect(isUpcoming(booking({ status: 'pending' }), now)).toBe(true));
  it('sorts upcoming soonest first and keeps past in the order given', () => {
    const a = booking({ id: 'a', startsIn: 48 });
    const b = booking({ id: 'b', startsIn: 3 });
    const c = booking({ id: 'c', startsIn: -5 });
    const d = booking({ id: 'd', status: 'cancelled', startsIn: 30 });
    const { upcoming, past } = splitBookings([a, b, d, c], now);
    expect(upcoming.map((x) => x.id)).toEqual(['b', 'a']);
    expect(past.map((x) => x.id)).toEqual(['d', 'c']);
  });
});

describe('canCancel', () => {
  it('only a pending or confirmed booking that has not started', () => {
    expect(canCancel(booking({ status: 'confirmed' }), now)).toBe(true);
    expect(canCancel(booking({ status: 'pending' }), now)).toBe(true);
    expect(canCancel(booking({ status: 'cancelled' }), now)).toBe(false);
    expect(canCancel(booking({ status: 'completed' }), now)).toBe(false);
    expect(canCancel(booking({ startsIn: -0.5 }), now)).toBe(false);
  });
});

describe('refund shown before cancelling', () => {
  it('matches the policy at each band', () => {
    expect(refundIfCancelled(booking({ startsIn: 7 }), now)).toBe(40_000);
    expect(refundIfCancelled(booking({ startsIn: 6 }), now)).toBe(20_000);
    expect(refundIfCancelled(booking({ startsIn: 3 }), now)).toBe(20_000);
    expect(refundIfCancelled(booking({ startsIn: 1 }), now)).toBe(0);
  });
  it('says why', () => {
    expect(refundReason(booking({ startsIn: 7 }), now)).toMatch(/everything back/);
    expect(refundReason(booking({ startsIn: 3 }), now)).toMatch(/50%/);
    expect(refundReason(booking({ startsIn: 1 }), now)).toMatch(/nothing is refunded/);
  });
  it('words the result', () => {
    expect(cancelledMessage(20_000)).toContain('₹200');
    expect(cancelledMessage(0)).toBe('Nothing was refunded.');
  });
});

describe('statusBadge', () => {
  it('labels every status', () => {
    for (const s of ['held', 'pending', 'confirmed', 'completed', 'cancelled', 'rejected', 'expired'] as const) expect(statusBadge(s).label).not.toBe('');
  });
});
