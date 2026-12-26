import { describe, expect, it } from 'vitest';
import { addDays, analyticsQuery, hoursText, occupancyDetail, occupancyText, rangeDates, revenueText } from './dashboard';

// 11:00 am in Kolkata on Sat 26 Dec 2026 (05:30 UTC).
const now = new Date('2026-12-26T05:30:00Z');

describe('addDays', () => {
  it('moves across month and year ends', () => {
    expect(addDays('2026-12-26', 6)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });
});

describe('rangeDates', () => {
  it('covers seven days ending today, both included', () => expect(rangeDates('last7', now)).toEqual({ from: '2026-12-20', to: '2026-12-26' }));
  it('covers thirty days ending today', () => expect(rangeDates('last30', now)).toEqual({ from: '2026-11-27', to: '2026-12-26' }));
  it('runs from the 1st of the month to today', () => expect(rangeDates('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-26' }));
  it('looks seven days ahead, starting today', () => expect(rangeDates('next7', now)).toEqual({ from: '2026-12-26', to: '2027-01-01' }));
  it('uses the Kolkata day, not the UTC day', () => {
    // 00:30 in Kolkata on the 27th is still the 26th in UTC.
    expect(rangeDates('last7', new Date('2026-12-26T19:00:00Z')).to).toBe('2026-12-27');
  });
  it('stays within what the API accepts (at most 366 days)', () => {
    const { from, to } = rangeDates('last30', now);
    expect((Date.parse(to) - Date.parse(from)) / 86_400_000).toBeLessThan(366);
  });
});

describe('analyticsQuery', () => {
  it('sends the court only when one is chosen', () => {
    expect(analyticsQuery('last7', 'all', now)).toEqual({ from: '2026-12-20', to: '2026-12-26' });
    expect(analyticsQuery('last7', 'c1', now)).toEqual({ from: '2026-12-20', to: '2026-12-26', courtId: 'c1' });
  });
});

describe('wording', () => {
  it('writes occupancy as a percentage, or a dash when there was nothing to fill', () => {
    expect(occupancyText(0.6234)).toBe('62%');
    expect(occupancyText(0)).toBe('0%');
    expect(occupancyText(1)).toBe('100%');
    expect(occupancyText(null)).toBe('–');
  });
  it('writes hours', () => {
    expect(hoursText(1)).toBe('1 hour');
    expect(hoursText(7.5)).toBe('7.5 hours');
    expect(hoursText(0)).toBe('0 hours');
  });
  it('writes money and the detail under occupancy', () => {
    expect(revenueText(123400)).toBe('₹1,234');
    expect(occupancyDetail({ bookedHours: 12, sellableHours: 96, occupancy: 0.125 })).toBe('12 hours booked of 96 hours open.');
    expect(occupancyDetail({ bookedHours: 0, sellableHours: 0, occupancy: null })).toBe('No opening hours in this range.');
  });
});
