import { describe, expect, it } from 'vitest';
import { DEFAULT_TIME, HOUR_OPTIONS, nextDays } from './days';

describe('nextDays', () => {
  // 2030-03-04 10:00 in Kolkata is 04:30 UTC.
  const monday = new Date('2030-03-04T04:30:00Z');

  it('starts with today and tomorrow, then names the day', () => {
    const days = nextDays(monday);
    expect(days).toHaveLength(14);
    expect(days[0]).toEqual({ date: '2030-03-04', label: 'Today' });
    expect(days[1]).toEqual({ date: '2030-03-05', label: 'Tomorrow' });
    expect(days[2]).toEqual({ date: '2030-03-06', label: 'Wed, 6 Mar' });
  });

  it('crosses the end of a month and keeps dates in order', () => {
    const days = nextDays(monday);
    expect(days[13]!.date).toBe('2030-03-17');
    const late = nextDays(new Date('2030-02-27T04:30:00Z'));
    expect(late.slice(0, 4).map((d) => d.date)).toEqual(['2030-02-27', '2030-02-28', '2030-03-01', '2030-03-02']);
  });

  it('uses the date in Kolkata, not in UTC', () => {
    // 23:30 UTC on the 4th is 05:00 on the 5th in Kolkata.
    expect(nextDays(new Date('2030-03-04T23:30:00Z'))[0]!.date).toBe('2030-03-05');
  });
});

describe('HOUR_OPTIONS', () => {
  it('runs from 6 am to 10 pm on the hour', () => {
    expect(HOUR_OPTIONS[0]).toEqual({ value: '06:00', label: '6 am' });
    expect(HOUR_OPTIONS.find((o) => o.value === '12:00')!.label).toBe('12 pm');
    expect(HOUR_OPTIONS.at(-1)).toEqual({ value: '22:00', label: '10 pm' });
  });

  it('includes the default time, and every value is a time the API accepts', () => {
    expect(HOUR_OPTIONS.some((o) => o.value === DEFAULT_TIME)).toBe(true);
    expect(HOUR_OPTIONS.every((o) => /^([01]\d|2[0-3]):[0-5]\d$/.test(o.value))).toBe(true);
  });
});
