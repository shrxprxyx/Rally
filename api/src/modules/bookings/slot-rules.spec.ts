import { describe, expect, it } from 'vitest';
import { checkSlot, localParts, type DayHours } from './slot-rules.js';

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
