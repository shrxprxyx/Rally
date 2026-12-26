import { describe, expect, it } from 'vitest';
import { ACTION_COPY, NO_FILTERS, type OwnerBookingItem, actionsFor, ownerStatusBadge, answerBy, answerNote, bookingsQuery, isFiltered } from './ownerBookings';

const HOUR = 3_600_000;
const now = new Date('2031-01-10T10:00:00Z');
const at = (hours: number) => new Date(now.getTime() + hours * HOUR).toISOString();
const booking = (over: Partial<OwnerBookingItem> = {}): OwnerBookingItem => ({
  id: 'b1',
  courtId: 'c1',
  courtName: 'Court 1',
  sport: 'tennis',
  status: 'confirmed',
  startTime: at(5),
  endTime: at(6),
  amountPaise: 70000,
  createdAt: at(-1),
  player: { name: 'Asha' },
  ...over,
});

describe('bookingsQuery', () => {
  it('sends only the filters that are set', () => {
    expect(bookingsQuery(NO_FILTERS, 0)).toEqual({ limit: 20, offset: 0 });
    expect(bookingsQuery({ status: 'pending', date: '2031-01-11', courtId: 'c1' }, 20)).toEqual({ limit: 20, offset: 20, status: 'pending', date: '2031-01-11', courtId: 'c1' });
  });
  it('knows when a filter is on', () => {
    expect(isFiltered(NO_FILTERS)).toBe(false);
    expect(isFiltered({ ...NO_FILTERS, date: '2031-01-11' })).toBe(true);
  });
});

describe('actionsFor', () => {
  it('offers decline and accept for a waiting request that has not started', () => expect(actionsFor(booking({ status: 'pending' }), now)).toEqual(['reject', 'approve']));
  it('offers only decline once a waiting request has started', () => expect(actionsFor(booking({ status: 'pending', startTime: at(-1) }), now)).toEqual(['reject']));
  it('offers cancel for a confirmed booking that has not started', () => expect(actionsFor(booking(), now)).toEqual(['cancel']));
  it('offers nothing for a confirmed booking that has started, or any closed one', () => {
    expect(actionsFor(booking({ startTime: at(-0.5) }), now)).toEqual([]);
    for (const status of ['cancelled', 'rejected', 'expired', 'completed'] as const) expect(actionsFor(booking({ status }), now)).toEqual([]);
  });
});

describe('ownerStatusBadge', () => {
  it('says a waiting request is waiting for the owner, and leaves the rest as the player sees them', () => {
    expect(ownerStatusBadge('pending').label).toBe('Waiting for you');
    expect(ownerStatusBadge('confirmed').label).toBe('Confirmed');
  });
});

describe('answer deadline', () => {
  it('is 30 minutes after the player booked', () => {
    expect(answerBy({ createdAt: '2031-01-10T09:00:00Z' }).toISOString()).toBe('2031-01-10T09:30:00.000Z');
  });
  it('says when to answer by, and when time has run out', () => {
    expect(answerNote(booking({ status: 'pending', createdAt: at(-0.2) }), now)).toMatch(/^Answer by /);
    expect(answerNote(booking({ status: 'pending', createdAt: at(-1) }), now)).toBe('Time to answer has run out');
    expect(answerNote(booking(), now)).toBeNull();
  });
});

describe('what the owner is told', () => {
  const b = booking();
  it('says the player gets everything back, before confirming', () => {
    expect(ACTION_COPY.reject.body(b)).toContain('full ₹700 back');
    expect(ACTION_COPY.cancel.body(b)).toContain('full ₹700 back, however close the start is');
  });
  it('words the result with what was refunded', () => {
    expect(ACTION_COPY.cancel.done(b, { id: 'b1', status: 'cancelled', refundPaise: 70000 })).toBe('Cancelled. ₹700 went back to Asha.');
    expect(ACTION_COPY.approve.done(b, { id: 'b1', status: 'confirmed', refundPaise: 0 })).toBe('Accepted. The slot is confirmed for Asha.');
  });
});
