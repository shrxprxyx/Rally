import { type Sport, type SetHoursInput, type SetPricesInput, setPricesSchema } from '@rally/shared';
import { WEEKDAY_NAMES, clockTime, sportLabel } from './courts';
import type { OwnerCourt } from './facilities';
import { formatRupees } from './format';

// Editing a court's opening hours and prices. The API replaces the whole week and the whole price list in one call, so the app
// holds the whole thing while the owner edits and sends it once. Plain TypeScript, tested in courtEdit.spec.ts.

// Monday first, like the player's court screen. 0 is Sunday, as in the API.
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const dayName = (weekday: number) => WEEKDAY_NAMES[weekday]!;
export const dayShort = (weekday: number) => dayName(weekday).slice(0, 3);

// Every half hour from 4:00 am to 11:30 pm. The API has no "24:00", so the last a court can close is 11:30 pm here.
export const TIME_OPTIONS: string[] = Array.from({ length: 40 }, (_, i) => {
  const minutes = 4 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});
export const SLOT_OPTIONS = [30, 60, 90, 120];

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// ---- Opening hours ----

export type DayHours = { opensAt: string; closesAt: string; slotMinutes: number };
// A weekday with no hours is closed.
export type WeekHours = Record<number, DayHours | null>;
export const DEFAULT_DAY: DayHours = { opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 };

export function weekFrom(hours: OwnerCourt['hours']): WeekHours {
  const week: WeekHours = {};
  for (const weekday of WEEK_ORDER) {
    const day = hours.find((h) => h.weekday === weekday);
    week[weekday] = day ? { opensAt: day.opensAt, closesAt: day.closesAt, slotMinutes: day.slotMinutes } : null;
  }
  return week;
}

export const hoursBody = (week: WeekHours): SetHoursInput => ({
  hours: WEEK_ORDER.flatMap((weekday) => (week[weekday] ? [{ weekday, ...week[weekday]! }] : [])).sort((a, b) => a.weekday - b.weekday),
});

// What is wrong with one day, in words, or undefined. The same rules as the API's operatingHoursSchema.
export function dayError(day: DayHours): string | undefined {
  if (day.opensAt >= day.closesAt) return 'It must open before it closes';
  if (toMinutes(day.closesAt) - toMinutes(day.opensAt) < day.slotMinutes) return 'The opening hours must fit at least one slot';
  return undefined;
}

export function weekError(week: WeekHours): string | undefined {
  for (const weekday of WEEK_ORDER) {
    const day = week[weekday];
    const problem = day && dayError(day);
    if (problem) return `${dayName(weekday)}: ${problem}`;
  }
  return undefined;
}

export const copyToAll = (day: DayHours): WeekHours => Object.fromEntries(WEEK_ORDER.map((d) => [d, { ...day }])) as WeekHours;

export const sameWeek = (a: WeekHours, b: WeekHours) =>
  WEEK_ORDER.every((d) => {
    const x = a[d];
    const y = b[d];
    return x === y || (!!x && !!y && x.opensAt === y.opensAt && x.closesAt === y.closesAt && x.slotMinutes === y.slotMinutes);
  });

export const daySummary = (day: DayHours | null) => (day ? `${clockTime(day.opensAt)} to ${clockTime(day.closesAt)}, ${day.slotMinutes} min slots` : 'Closed');

// ---- Prices ----

// The API stores one rule per weekday. The owner thinks "Monday to Friday, 6 am to 6 pm, ₹500", so rules that are the same
// except for the weekday are shown as one line.
export type PriceLine = { sport: Sport; weekdays: number[]; startTime: string; endTime: string; pricePaise: number };
type Rule = SetPricesInput['prices'][number];

// Rules for sports the court no longer offers are dropped: the API refuses them, and nothing could use them.
export function linesFrom(rules: OwnerCourt['prices'], sports: Sport[]): PriceLine[] {
  const grouped = new Map<string, PriceLine>();
  for (const r of rules) {
    if (!sports.includes(r.sport)) continue;
    const key = `${r.sport}|${r.startTime}|${r.endTime}|${r.pricePaise}`;
    const line = grouped.get(key);
    if (line) line.weekdays.push(r.weekday);
    else grouped.set(key, { sport: r.sport, weekdays: [r.weekday], startTime: r.startTime, endTime: r.endTime, pricePaise: r.pricePaise });
  }
  return [...grouped.values()]
    .map((l) => ({ ...l, weekdays: sortWeek(l.weekdays) }))
    .sort((a, b) => a.sport.localeCompare(b.sport) || a.startTime.localeCompare(b.startTime) || a.pricePaise - b.pricePaise);
}

const sortWeek = (days: number[]) => [...days].sort((a, b) => WEEK_ORDER.indexOf(a as never) - WEEK_ORDER.indexOf(b as never));

export const rulesFrom = (lines: PriceLine[]): Rule[] =>
  lines.flatMap((l) => l.weekdays.map((weekday) => ({ sport: l.sport, weekday, startTime: l.startTime, endTime: l.endTime, pricePaise: l.pricePaise })));

export const pricesBody = (lines: PriceLine[]): SetPricesInput => ({ prices: rulesFrom(lines) });

// What is wrong with the list, or undefined: one line's own mistakes first, then the API's rule that ranges must not overlap.
export function pricesError(lines: PriceLine[]): string | undefined {
  for (const l of lines) {
    if (l.weekdays.length === 0) return `${sportLabel(l.sport)}: pick at least one day`;
    if (l.startTime >= l.endTime) return `${sportLabel(l.sport)}: a price must start before it ends`;
  }
  const result = setPricesSchema.safeParse(pricesBody(lines));
  return result.success ? undefined : result.error.issues[0]?.message;
}

// "Every day", "Monday to Friday", "Saturday, Sunday".
export function daysLabel(weekdays: number[]): string {
  const days = sortWeek(weekdays);
  if (days.length === 7) return 'Every day';
  const consecutive = days.length > 2 && days.every((d, i) => i === 0 || WEEK_ORDER.indexOf(d as never) === WEEK_ORDER.indexOf(days[i - 1] as never) + 1);
  if (consecutive) return `${dayName(days[0]!)} to ${dayName(days[days.length - 1]!)}`;
  return days.map(dayName).join(', ');
}

// 23:59 is how "until the end of the day" is stored, since the API has no 24:00.
export const END_OF_DAY = '23:59';
export const lineText = (l: PriceLine) => `${daysLabel(l.weekdays)}, ${clockTime(l.startTime)} to ${l.endTime === END_OF_DAY ? 'the end of the day' : clockTime(l.endTime)}`;

// Rupees as typed ("500", "350.50") to whole paise. Undefined for anything else, including a negative or a third decimal.
export function rupeesToPaise(text: string): number | undefined {
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return undefined;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}
export const paiseToRupeesText = (paise: number) => (paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2));
export const priceText = (paise: number) => formatRupees(paise);

// Open slots that have no price cannot be booked, so the owner is told, sport by sport and day by day. A slot is priced by the
// minute it starts, like the API does (a rule covers its start up to, not including, its end).
export function coverageGaps(week: WeekHours, lines: PriceLine[], sports: Sport[]): string[] {
  const gaps: string[] = [];
  for (const sport of sports) {
    const missing: number[] = [];
    for (const weekday of WEEK_ORDER) {
      const day = week[weekday];
      if (!day) continue;
      const open = toMinutes(day.opensAt);
      const close = toMinutes(day.closesAt);
      for (let start = open; start + day.slotMinutes <= close; start += day.slotMinutes) {
        const priced = lines.some((l) => l.sport === sport && l.weekdays.includes(weekday) && toMinutes(l.startTime) <= start && start < toMinutes(l.endTime));
        if (!priced) {
          missing.push(weekday);
          break;
        }
      }
    }
    if (missing.length === 0) continue;
    gaps.push(!lines.some((l) => l.sport === sport) ? `${sportLabel(sport)} has no price yet.` : `${sportLabel(sport)} has slots with no price on ${missing.map(dayShort).join(', ')}.`);
  }
  return gaps;
}
