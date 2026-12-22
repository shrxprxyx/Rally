import { formatDate, kolkataDate } from './format';

// The days a player can choose from, and the times of day for the availability filter. Plain TypeScript, tested in days.spec.ts.
// Days are calendar days in Asia/Kolkata, which has no daylight saving, so adding 24 hours always lands on the next day.

export const BOOKING_DAYS = 14;
const DAY_MS = 86_400_000;

// Today and the next 13 days, as { date: "2030-03-04", label: "Today" | "Tomorrow" | "Wed, 6 Mar" }.
export function nextDays(now: Date = new Date(), count: number = BOOKING_DAYS): { date: string; label: string }[] {
  return Array.from({ length: count }, (_, i) => {
    const day = new Date(now.getTime() + i * DAY_MS);
    return { date: kolkataDate(day), label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : formatDate(day) };
  });
}

// Whole hours a slot can start at, for the availability filter. The API wants the exact start of a slot, and slots start on
// the hour for most courts. "06:00" to "22:00".
export const HOUR_OPTIONS = Array.from({ length: 17 }, (_, i) => {
  const hours = i + 6;
  return { value: `${String(hours).padStart(2, '0')}:00`, label: `${hours % 12 === 0 ? 12 : hours % 12} ${hours < 12 ? 'am' : 'pm'}` };
});
export const DEFAULT_TIME = '18:00';
