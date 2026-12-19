import { RULES } from '@rally/shared';

// Pure slot checks (BKG-1). Availability is never checked here: the database decides overlaps (BKG-2).

export type DayHours = { opensAt: string; closesAt: string; slotMinutes: number };

export type SlotProblem = 'SLOT_IN_PAST' | 'OUTSIDE_OPERATING_HOURS' | 'SLOT_MISALIGNED';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: RULES.timezone,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// Operating hours are wall-clock times in Asia/Kolkata (NFR-12). Weekday 0 is Sunday.
export function localParts(date: Date): { weekday: number; minutes: number } {
  const parts = Object.fromEntries(clock.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    weekday: WEEKDAYS.indexOf(parts.weekday!),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

// Accepts "HH:MM" or the "HH:MM:SS" that Postgres returns for a time column.
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// A booking is exactly one slot. Slots start at opening time and repeat every `slotMinutes`.
export function checkSlot(start: Date, end: Date, hours: DayHours | undefined, now: Date): SlotProblem | null {
  if (start.getTime() <= now.getTime()) return 'SLOT_IN_PAST';
  if (!hours) return 'OUTSIDE_OPERATING_HOURS';

  const slotMs = hours.slotMinutes * 60_000;
  if (start.getTime() % 60_000 !== 0 || end.getTime() - start.getTime() !== slotMs) return 'SLOT_MISALIGNED';

  const startMinutes = localParts(start).minutes;
  const opens = toMinutes(hours.opensAt);
  if (startMinutes < opens || startMinutes + hours.slotMinutes > toMinutes(hours.closesAt)) {
    return 'OUTSIDE_OPERATING_HOURS';
  }
  if ((startMinutes - opens) % hours.slotMinutes !== 0) return 'SLOT_MISALIGNED';
  return null;
}
