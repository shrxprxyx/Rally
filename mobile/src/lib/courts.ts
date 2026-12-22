import { RULES, SPORTS, type Sport } from '@rally/shared';
import { DEFAULT_TIME } from './days';
import { formatRupees } from './format';

// What the court list needs, apart from React Native: the shapes the API sends, the filters a player can choose, and how
// they become a request. Plain TypeScript, so it is tested in Node (courts.spec.ts).

export type Coords = { lat: number; lng: number };

// One row of GET /v1/courts (see DiscoveryService.list). The distance is in kilometres, rounded to 100 m (NFR-10).
export type CourtListItem = {
  id: string;
  name: string;
  sports: Sport[];
  fromPaise: number | null;
  distanceKm: number;
  rating: number | null;
  imageUrl: string | null;
  facility: { id: string; name: string; address: string; location: { lat: number; lng: number } };
};

export type CourtsPage = { items: CourtListItem[]; limit: number; offset: number };

export const PAGE_SIZE = RULES.pagination.defaultLimit;

// The price choices. A few ranges are easier to pick on a phone than two number fields. Paise, like every amount.
export type PriceBand = 'any' | 'under500' | 'from500' | 'over1000';
export const PRICE_BANDS: Record<PriceBand, { label: string; minPricePaise?: number; maxPricePaise?: number }> = {
  any: { label: 'Any price' },
  under500: { label: 'Under ₹500', maxPricePaise: 50_000 },
  from500: { label: '₹500 to ₹1,000', minPricePaise: 50_000, maxPricePaise: 100_000 },
  over1000: { label: 'Above ₹1,000', minPricePaise: 100_000 },
};
export const PRICE_BAND_KEYS = Object.keys(PRICE_BANDS) as PriceBand[];

// `date` is "any" or a day ("2030-03-04"). With a day chosen, `time` is a slot start ("18:00") and only courts with a free slot
// starting then are listed (the API takes the two together).
export type CourtFilters = { sport: Sport | 'all'; price: PriceBand; date: 'any' | string; time: string };
export const NO_FILTERS: CourtFilters = { sport: 'all', price: 'any', date: 'any', time: DEFAULT_TIME };

// Whether anything narrows the list. The time alone does nothing until a day is chosen.
export const isFiltered = (f: CourtFilters) => f.sport !== 'all' || f.price !== 'any' || f.date !== 'any';

export const SPORT_LABELS: Record<Sport, string> = {
  badminton: 'Badminton',
  football: 'Football',
  basketball: 'Basketball',
  tennis: 'Tennis',
  pickleball: 'Pickleball',
};
export const sportLabel = (sport: Sport) => SPORT_LABELS[sport];
export const SPORT_OPTIONS = SPORTS;

// Three decimals is about 110 m. GPS drifts by more than that while a person stands still, and a changing number would
// fetch the list again for nothing. The API rounds the distance to 100 m anyway, so nothing visible is lost.
const roundCoord = (value: number) => Math.round(value * 1000) / 1000;

// The query string of GET /v1/courts for one page. The same filters and place give the same query, so they share a cache entry.
export function courtsQuery(coords: Coords, filters: CourtFilters, offset: number) {
  const band = PRICE_BANDS[filters.price];
  return {
    lat: roundCoord(coords.lat),
    lng: roundCoord(coords.lng),
    sport: filters.sport === 'all' ? undefined : filters.sport,
    minPricePaise: band.minPricePaise,
    maxPricePaise: band.maxPricePaise,
    date: filters.date === 'any' ? undefined : filters.date,
    time: filters.date === 'any' ? undefined : filters.time,
    limit: PAGE_SIZE,
    offset,
  };
}

// Where the next page starts, or undefined when this one came back short, which means there is nothing more.
export function nextOffset(page: CourtsPage): number | undefined {
  return page.items.length < page.limit ? undefined : page.offset + page.limit;
}

// GET /v1/courts/:id (see DiscoveryService.detail). Weekdays count from Sunday = 0, like the API, and times are "HH:MM".
export type CourtHours = { weekday: number; opensAt: string; closesAt: string; slotMinutes: number };
export type CourtDetail = {
  id: string;
  name: string;
  description: string | null;
  requiresApproval: boolean;
  sports: Sport[];
  facility: { id: string; name: string; address: string; description: string | null; location: { lat: number; lng: number } };
  hours: CourtHours[];
  images: { id: string; position: number; url: string }[];
  priceSummary: { sport: Sport; fromPaise: number; toPaise: number }[];
};

// "06:00" -> "6:00 am", "13:30" -> "1:30 pm", "00:00" -> "12:00 am".
function clockTime(time: string): string {
  const hours = Number(time.slice(0, 2));
  return `${hours % 12 === 0 ? 12 : hours % 12}:${time.slice(3, 5)} ${hours < 12 ? 'am' : 'pm'}`;
}

const WEEK_FROM_MONDAY = [1, 2, 3, 4, 5, 6, 0];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// The week as seven rows, Monday first, for the details screen. A day with no hours row means the court is closed.
export function weekRows(hours: CourtHours[]): { day: string; text: string; slotMinutes?: number }[] {
  return WEEK_FROM_MONDAY.map((weekday) => {
    const row = hours.find((h) => h.weekday === weekday);
    return row ? { day: WEEKDAY_NAMES[weekday]!, text: `${clockTime(row.opensAt)} to ${clockTime(row.closesAt)}`, slotMinutes: row.slotMinutes } : { day: WEEKDAY_NAMES[weekday]!, text: 'Closed' };
  });
}

// "₹350", or "₹350 to ₹500" when the price changes through the day or the week.
export function priceRange(fromPaise: number, toPaise: number): string {
  return fromPaise === toPaise ? formatRupees(fromPaise) : `${formatRupees(fromPaise)} to ${formatRupees(toPaise)}`;
}
