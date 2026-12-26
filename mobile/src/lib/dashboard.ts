import { formatRupees, kolkataDate } from './format';

// The owner's dashboard (OWN-9): revenue and occupancy for a range of days. The API counts a booking on the day it starts, in
// Asia/Kolkata, and includes both end days. Plain TypeScript, tested in dashboard.spec.ts.
export type RangeKey = 'last7' | 'last30' | 'month' | 'next7';
export const RANGES: { value: RangeKey; label: string }[] = [
  { value: 'last7', label: 'Last 7 days' },
  { value: 'last30', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'next7', label: 'Next 7 days' },
];
export const DEFAULT_RANGE: RangeKey = 'last7';

// GET /v1/owner/analytics.
export type Analytics = {
  from: string;
  to: string;
  courts: number;
  revenuePaise: number;
  bookedCount: number;
  bookedHours: number;
  sellableHours: number;
  occupancy: number | null;
};

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// The two days a range covers, both included. "This month" runs from the 1st to today, so days that have not happened do not
// pull occupancy down; "Next 7 days" is the other way round, for looking ahead.
export function rangeDates(key: RangeKey, now: Date): { from: string; to: string } {
  const today = kolkataDate(now);
  switch (key) {
    case 'last7':
      return { from: addDays(today, -6), to: today };
    case 'last30':
      return { from: addDays(today, -29), to: today };
    case 'month':
      return { from: `${today.slice(0, 8)}01`, to: today };
    case 'next7':
      return { from: today, to: addDays(today, 6) };
  }
}

// The query string for the API. A court filter left on "all" is not sent.
export const analyticsQuery = (key: RangeKey, courtId: 'all' | string, now: Date) => ({ ...rangeDates(key, now), ...(courtId !== 'all' && { courtId }) });

// "62%", or a dash when the courts had no opening hours in the range, so there was nothing to fill.
export const occupancyText = (occupancy: number | null) => (occupancy === null ? '–' : `${Math.round(occupancy * 100)}%`);

// 12 -> "12 hours", 1 -> "1 hour", 7.5 -> "7.5 hours".
export const hoursText = (hours: number) => `${hours} ${hours === 1 ? 'hour' : 'hours'}`;

export const revenueText = (paise: number) => formatRupees(paise);

// Under the occupancy: how many of the sellable hours were booked.
export const occupancyDetail = (a: Pick<Analytics, 'bookedHours' | 'sellableHours' | 'occupancy'>) =>
  a.occupancy === null ? 'No opening hours in this range.' : `${hoursText(a.bookedHours)} booked of ${hoursText(a.sellableHours)} open.`;
