import { describe, expect, it } from 'vitest';
import { buildSlots, checkSlot, localInstant, localParts, weekdayOf, type DayHours } from './slot-rules.js';

const hours: DayHours = { opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 };
const now = new Date('2030-01-01T00:00:00Z');

// 10:00 in Asia/Kolkata is 04:30 UTC.
const slot = (istHour: number, istMinute = 0, minutes = 60) => {
  const start = new Date(Date.UTC(2030, 0, 2, istHour, istMinute) - 330 * 60_000);
  return [start, new Date(start.getTime() + minutes * 60_000)] as const;
};

describe('localParts', () => {
  it('reads weekday and minutes in Asia/Kolkata', () => {
    // 2030-01-02 is a Wednesday. 20:00 UTC on Tuesday is already 01:30 on Wednesday in India.
    expect(localParts(new Date('2030-01-01T20:00:00Z'))).toEqual({ weekday: 3, minutes: 90 });
    expect(localParts(new Date('2030-01-06T18:29:00Z')).weekday).toBe(0); // Sunday 23:59 IST
  });
});

describe('checkSlot', () => {
  it('accepts a slot inside opening hours', () => {
    expect(checkSlot(...slot(10), hours, now)).toBeNull();
  });

  it('accepts the first and the last slot of the day', () => {
    expect(checkSlot(...slot(6), hours, now)).toBeNull();
    expect(checkSlot(...slot(21), hours, now)).toBeNull();
  });

  it('rejects a slot that is not in the future', () => {
    const [start, end] = slot(10);
    expect(checkSlot(start, end, hours, start)).toBe('SLOT_IN_PAST');
    expect(checkSlot(start, end, hours, new Date(start.getTime() + 1))).toBe('SLOT_IN_PAST');
  });

  it('rejects a day with no operating hours', () => {
    expect(checkSlot(...slot(10), undefined, now)).toBe('OUTSIDE_OPERATING_HOURS');
  });

  it('rejects slots before opening or after closing', () => {
    expect(checkSlot(...slot(5), hours, now)).toBe('OUTSIDE_OPERATING_HOURS');
    expect(checkSlot(...slot(22), hours, now)).toBe('OUTSIDE_OPERATING_HOURS');
  });

  it('rejects a slot that runs past closing time', () => {
    expect(checkSlot(...slot(21, 30, 30), { ...hours, slotMinutes: 30 }, now)).toBeNull();
    expect(checkSlot(...slot(21, 30), hours, now)).toBe('OUTSIDE_OPERATING_HOURS');
    expect(checkSlot(...slot(21, 0, 120), { ...hours, slotMinutes: 120 }, now)).toBe('OUTSIDE_OPERATING_HOURS');
  });

  it('rejects a start that is off the slot grid', () => {
    expect(checkSlot(...slot(10, 30), hours, now)).toBe('SLOT_MISALIGNED');
  });

  it('aligns to opening time, not to the hour', () => {
    const halfPast = { opensAt: '06:30', closesAt: '22:30', slotMinutes: 60 };
    expect(checkSlot(...slot(10, 30), halfPast, now)).toBeNull();
    expect(checkSlot(...slot(10, 0), halfPast, now)).toBe('SLOT_MISALIGNED');
  });

  it('rejects a duration that is not exactly one slot', () => {
    expect(checkSlot(...slot(10, 0, 30), hours, now)).toBe('SLOT_MISALIGNED');
    expect(checkSlot(...slot(10, 0, 120), hours, now)).toBe('SLOT_MISALIGNED');
  });

  it('rejects a start with seconds', () => {
    const [start, end] = slot(10);
    const shifted = new Date(start.getTime() + 1_000);
    expect(checkSlot(shifted, new Date(end.getTime() + 1_000), hours, now)).toBe('SLOT_MISALIGNED');
  });

  it('reads Postgres time values with seconds', () => {
    expect(checkSlot(...slot(10), { ...hours, opensAt: '06:00:00', closesAt: '22:00:00' }, now)).toBeNull();
  });
});

describe('buildSlots', () => {
  it('builds hourly slots from opening to closing, as UTC instants', () => {
    const slots = buildSlots('2030-03-04', hours);
    expect(slots).toHaveLength(16);
    // 06:00 IST is 00:30 UTC.
    expect(slots[0]!.start.toISOString()).toBe('2030-03-04T00:30:00.000Z');
    expect(slots[0]!.end.toISOString()).toBe('2030-03-04T01:30:00.000Z');
    expect(slots[15]!.end.toISOString()).toBe('2030-03-04T16:30:00.000Z');
  });

  it('keeps slots back to back with no gap or overlap', () => {
    const slots = buildSlots('2030-03-04', hours);
    slots.slice(1).forEach((s, i) => expect(s.start).toEqual(slots[i]!.end));
  });

  it('uses the slot length, and drops a trailing gap shorter than one slot', () => {
    const slots = buildSlots('2030-03-04', { opensAt: '06:00', closesAt: '07:45', slotMinutes: 45 });
    expect(slots).toHaveLength(2);
    expect(buildSlots('2030-03-04', { opensAt: '06:00', closesAt: '08:00', slotMinutes: 45 })).toHaveLength(2);
  });

  it('puts a slot that starts before 05:30 IST on the previous UTC day', () => {
    const [first] = buildSlots('2030-03-04', { opensAt: '00:00', closesAt: '02:00', slotMinutes: 60 });
    expect(first!.start.toISOString()).toBe('2030-03-03T18:30:00.000Z');
  });

  it('stays inside the local day for a late closing time', () => {
    const slots = buildSlots('2030-03-04', { opensAt: '22:00', closesAt: '23:59', slotMinutes: 60 });
    expect(slots).toHaveLength(1);
    expect(slots[0]!.end.toISOString()).toBe('2030-03-04T17:30:00.000Z');
  });

  it('returns no slots on a closed day', () => {
    expect(buildSlots('2030-03-04', undefined)).toEqual([]);
  });

  it('agrees with checkSlot: every built slot is valid', () => {
    const before = new Date('2030-01-01T00:00:00Z');
    for (const s of buildSlots('2030-03-04', hours)) expect(checkSlot(s.start, s.end, hours, before)).toBeNull();
  });
});

describe('weekdayOf', () => {
  it('returns the weekday of the local date, Sunday as 0', () => {
    expect(weekdayOf('2030-03-03')).toBe(0);
    expect(weekdayOf('2030-03-04')).toBe(1);
  });
});

describe('localInstant', () => {
  it('converts an Asia/Kolkata wall-clock time to UTC', () => {
    expect(localInstant('2030-03-04', '10:00').toISOString()).toBe('2030-03-04T04:30:00.000Z');
    expect(localInstant('2030-03-04', '03:00').toISOString()).toBe('2030-03-03T21:30:00.000Z');
  });
});
