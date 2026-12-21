import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, formatDistanceKm, formatRupees, formatTime, formatTimeRange, kolkataDate } from './format';

describe('formatRupees', () => {
  it('shows whole rupees without decimals and the rest with two', () => {
    expect(formatRupees(0)).toBe('₹0');
    expect(formatRupees(40_000)).toBe('₹400');
    expect(formatRupees(40_050)).toBe('₹400.50');
    expect(formatRupees(5)).toBe('₹0.05');
    expect(formatRupees(99)).toBe('₹0.99');
  });

  it('groups digits the Indian way', () => {
    expect(formatRupees(99_900)).toBe('₹999');
    expect(formatRupees(100_000)).toBe('₹1,000');
    expect(formatRupees(12_345_650)).toBe('₹1,23,456.50');
    expect(formatRupees(1_234_567_800)).toBe('₹1,23,45,678');
  });

  it('puts the minus sign before the symbol, and never shows -₹0', () => {
    expect(formatRupees(-5_000)).toBe('-₹50');
    expect(formatRupees(-0)).toBe('₹0');
  });
});

// 10:00 in Asia/Kolkata is 04:30 UTC.
describe('time and date in Asia/Kolkata', () => {
  it('formats a time on a 12-hour clock', () => {
    expect(formatTime('2030-03-04T04:30:00Z')).toBe('10:00 am');
    expect(formatTime('2030-03-04T06:30:00Z')).toBe('12:00 pm');
    expect(formatTime('2030-03-04T07:15:00Z')).toBe('12:45 pm');
    expect(formatTime('2030-03-04T18:30:00Z')).toBe('12:00 am');
    expect(formatTime('2030-03-04T16:30:00Z')).toBe('10:00 pm');
  });

  it('moves the date forward when the local day starts before UTC midnight', () => {
    // 00:30 IST on 5 March is still 4 March in UTC.
    expect(formatDate('2030-03-04T19:00:00Z')).toBe('Tue, 5 Mar');
    expect(kolkataDate('2030-03-04T19:00:00Z')).toBe('2030-03-05');
    expect(kolkataDate('2030-03-04T18:29:00Z')).toBe('2030-03-04');
    expect(kolkataDate('2030-03-04T18:30:00Z')).toBe('2030-03-05');
  });

  it('can include the year, and crosses the new year', () => {
    expect(formatDate('2030-03-04T04:30:00Z', { year: true })).toBe('Mon, 4 Mar 2030');
    expect(kolkataDate('2030-12-31T20:00:00Z')).toBe('2031-01-01');
    expect(formatDate('2030-12-31T20:00:00Z', { year: true })).toBe('Wed, 1 Jan 2031');
  });

  it('puts date and time together, and times as a range', () => {
    expect(formatDateTime('2030-03-04T04:30:00Z')).toBe('Mon, 4 Mar, 10:00 am');
    expect(formatTimeRange('2030-03-04T04:30:00Z', '2030-03-04T05:30:00Z')).toBe('10:00 am - 11:00 am');
  });

  it('accepts a Date as well as an ISO string, and defaults to now', () => {
    expect(formatTime(new Date('2030-03-04T04:30:00Z'))).toBe('10:00 am');
    expect(kolkataDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('formatDistanceKm', () => {
  it('reads in metres under a kilometre and kilometres above', () => {
    expect(formatDistanceKm(0)).toBe('Under 100 m');
    expect(formatDistanceKm(0.1)).toBe('100 m');
    expect(formatDistanceKm(0.4)).toBe('400 m');
    expect(formatDistanceKm(0.9)).toBe('900 m');
    expect(formatDistanceKm(1)).toBe('1 km');
    expect(formatDistanceKm(1.2)).toBe('1.2 km');
    expect(formatDistanceKm(12.3)).toBe('12.3 km');
    expect(formatDistanceKm(12)).toBe('12 km');
  });
});
