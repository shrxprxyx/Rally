import { buildSlots, weekdayOf, type DayHours, type Slot } from '../bookings/slot-rules.js';

// Pure revenue and occupancy maths (OWN-9). No database, no clock. Money is whole paise, time is whole minutes,
// and the ratio is only worked out once at the end, so nothing is rounded along the way.

export type Interval = { start: Date; end: Date };

// Every calendar day from `from` to `to`, both included ("YYYY-MM-DD", Asia/Kolkata).
export function datesBetween(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86_400_000) dates.push(new Date(t).toISOString().slice(0, 10));
  return dates;
}

export const minutesBetween = ({ start, end }: Interval) => (end.getTime() - start.getTime()) / 60_000;

// How many minutes two intervals share. Intervals include their start and exclude their end, so touching ones share none.
export function overlapMinutes(a: Interval, b: Interval): number {
  return Math.max(0, minutesBetween({ start: new Date(Math.max(a.start.getTime(), b.start.getTime())), end: new Date(Math.min(a.end.getTime(), b.end.getTime())) }));
}

// The bookings that earn money are confirmed and completed ones, plus cancelled ones, where the owner keeps whatever
// the refund policy did not give back (a player who cancels 3 hours ahead gets 50% back, so the owner keeps 50%).
// A request that is still waiting is not earned yet. Rejected and expired ones were refunded in full, so they add nothing.
const EARNING = new Set(['confirmed', 'completed', 'cancelled']);

export function revenuePaise(bookings: { status: string; amountPaise: number; refundPaise: number }[]): number {
  return bookings.filter((b) => EARNING.has(b.status)).reduce((sum, b) => sum + b.amountPaise - b.refundPaise, 0);
}

// The minutes a court can sell over these days: every slot its operating hours give, on each day, minus the time
// owner blocks take out of those slots (a block is time nobody can book, so it is not "empty"). `hours` is indexed by weekday.
export function sellableMinutes(dates: string[], hours: (DayHours | undefined)[], blocks: Interval[]): number {
  const slots: Slot[] = dates.flatMap((date) => buildSlots(date, hours[weekdayOf(date)]));
  const total = slots.reduce((sum, slot) => sum + minutesBetween({ start: slot.start, end: slot.end }), 0);
  const blocked = slots.reduce((sum, slot) => sum + blocks.reduce((inner, block) => inner + overlapMinutes({ start: slot.start, end: slot.end }, block), 0), 0);
  return total - blocked;
}

// Booked time divided by sellable time. Null when nothing could be sold, so the app shows "no data" rather than 0% or a divide-by-zero.
// It never goes above 1, even if the hours were shortened after bookings were made.
export function occupancy(bookedMinutes: number, sellable: number): number | null {
  if (sellable <= 0) return null;
  return Math.min(1, bookedMinutes / sellable);
}
