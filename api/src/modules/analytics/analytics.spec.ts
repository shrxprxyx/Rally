import { describe, expect, it } from 'vitest';
import { datesBetween, occupancy, overlapMinutes, revenuePaise, sellableMinutes, type Interval } from './analytics.js';

const at = (iso: string) => new Date(iso);
const span = (start: string, end: string): Interval => ({ start: at(start), end: at(end) });

// Open 06:00 to 22:00 in 60-minute slots every day: 16 sellable hours a day.
const everyDay = Array.from({ length: 7 }, () => ({ opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 }));

describe('datesBetween', () => {
  it('includes both ends, and one day when from equals to', () => {
    expect(datesBetween('2030-03-04', '2030-03-06')).toEqual(['2030-03-04', '2030-03-05', '2030-03-06']);
    expect(datesBetween('2030-03-04', '2030-03-04')).toEqual(['2030-03-04']);
  });

  it('crosses month and leap-day boundaries', () => {
    expect(datesBetween('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
  });
});

describe('overlapMinutes', () => {
  it('counts the shared time, and nothing for touching or separate intervals', () => {
    expect(overlapMinutes(span('2030-03-04T10:00Z', '2030-03-04T11:00Z'), span('2030-03-04T10:30Z', '2030-03-04T12:00Z'))).toBe(30);
    expect(overlapMinutes(span('2030-03-04T10:00Z', '2030-03-04T11:00Z'), span('2030-03-04T11:00Z', '2030-03-04T12:00Z'))).toBe(0);
    expect(overlapMinutes(span('2030-03-04T10:00Z', '2030-03-04T11:00Z'), span('2030-03-04T13:00Z', '2030-03-04T14:00Z'))).toBe(0);
  });
});

describe('revenuePaise', () => {
  it('adds what was paid minus what was refunded, for bookings that count', () => {
    expect(
      revenuePaise([
        { status: 'confirmed', amountPaise: 40_000, refundPaise: 0 },
        { status: 'completed', amountPaise: 40_000, refundPaise: 0 },
        { status: 'cancelled', amountPaise: 40_000, refundPaise: 20_000 }, // player cancelled late: the owner keeps half
        { status: 'cancelled', amountPaise: 40_000, refundPaise: 40_000 }, // owner cancelled: nothing kept
        { status: 'rejected', amountPaise: 40_000, refundPaise: 40_000 },
        { status: 'expired', amountPaise: 40_000, refundPaise: 40_000 },
        { status: 'pending', amountPaise: 40_000, refundPaise: 0 }, // not earned yet
      ]),
    ).toBe(100_000);
  });

  it('is zero for no bookings', () => {
    expect(revenuePaise([])).toBe(0);
  });
});

describe('sellableMinutes', () => {
  // 2030-03-04 is a Monday and 2030-03-05 a Tuesday.
  const days = ['2030-03-04', '2030-03-05'];

  it('adds up every slot of every day', () => {
    expect(sellableMinutes(days, everyDay, [])).toBe(2 * 16 * 60);
  });

  it('uses each weekday own hours, and nothing on a closed day', () => {
    const monday = 1;
    const hours = everyDay.map((h, weekday) => (weekday === monday ? { ...h, closesAt: '12:00' } : weekday === 2 ? undefined : h));
    expect(sellableMinutes(days, hours, [])).toBe(6 * 60);
  });

  it('ignores a closing gap shorter than one slot', () => {
    const hours = everyDay.map(() => ({ opensAt: '06:00', closesAt: '07:45', slotMinutes: 45 }));
    expect(sellableMinutes(['2030-03-04'], hours, [])).toBe(90);
  });

  it('takes blocked time out, and ignores a block outside opening hours', () => {
    // Monday 10:00 to 12:00 IST is 04:30 to 06:30 UTC.
    const block = span('2030-03-04T04:30:00Z', '2030-03-04T06:30:00Z');
    expect(sellableMinutes(days, everyDay, [block])).toBe(2 * 16 * 60 - 120);
    // Monday 23:00 to 23:30 IST: the court is shut then.
    expect(sellableMinutes(days, everyDay, [span('2030-03-04T17:30:00Z', '2030-03-04T18:00:00Z')])).toBe(2 * 16 * 60);
  });

  it('counts only the part of a block that falls inside opening hours', () => {
    // Monday 21:00 to 23:00 IST: one hour is inside the 22:00 close.
    expect(sellableMinutes(['2030-03-04'], everyDay, [span('2030-03-04T15:30:00Z', '2030-03-04T17:30:00Z')])).toBe(16 * 60 - 60);
  });
});

describe('occupancy', () => {
  it('is booked time over sellable time', () => {
    expect(occupancy(180, 1800)).toBeCloseTo(0.1);
    expect(occupancy(0, 1800)).toBe(0);
  });

  it('is null when nothing could be sold', () => {
    expect(occupancy(0, 0)).toBeNull();
    expect(occupancy(60, 0)).toBeNull();
  });

  it('never goes above 1', () => {
    expect(occupancy(600, 300)).toBe(1);
  });
});

// The worked example: Monday and Tuesday, open 16 hours a day (1920 minutes), one 2-hour block on Monday,
// three one-hour bookings. Sellable is 1920 - 120 = 1800 minutes, booked is 180, so occupancy is exactly 0.1.
describe('worked example', () => {
  it('matches the numbers worked out by hand', () => {
    const sellable = sellableMinutes(['2030-03-04', '2030-03-05'], everyDay, [span('2030-03-04T04:30:00Z', '2030-03-04T06:30:00Z')]);
    expect(sellable).toBe(1800);
    expect(occupancy(3 * 60, sellable)).toBe(0.1);
  });
});
