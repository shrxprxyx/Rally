import { RULES, SPORTS, type Sport } from '@rally/shared';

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

export type CourtFilters = { sport: Sport | 'all'; price: PriceBand };
export const NO_FILTERS: CourtFilters = { sport: 'all', price: 'any' };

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
    limit: PAGE_SIZE,
    offset,
  };
}

// Where the next page starts, or undefined when this one came back short, which means there is nothing more.
export function nextOffset(page: CourtsPage): number | undefined {
  return page.items.length < page.limit ? undefined : page.offset + page.limit;
}
