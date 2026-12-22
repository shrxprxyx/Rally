import { describe, expect, it } from 'vitest';
import { listCourtsQuerySchema } from '@rally/shared';
import { type CourtsPage, NO_FILTERS, PAGE_SIZE, PRICE_BAND_KEYS, courtsQuery, nextOffset, priceRange, weekRows } from './courts';

const place = { lat: 12.97161, lng: 77.59461 };
const page = (count: number, offset: number): CourtsPage => ({ items: Array.from({ length: count }, () => ({}) as never), limit: PAGE_SIZE, offset });

describe('courtsQuery', () => {
  it('rounds the place so that GPS drift does not change the query', () => {
    expect(courtsQuery(place, NO_FILTERS, 0)).toMatchObject({ lat: 12.972, lng: 77.595 });
    expect(courtsQuery({ lat: 12.97199, lng: 77.59399 }, NO_FILTERS, 0)).toMatchObject({ lat: 12.972, lng: 77.594 });
  });

  it('sends no sport and no price when nothing is chosen', () => {
    const query = courtsQuery(place, NO_FILTERS, 0);
    expect(query.sport).toBeUndefined();
    expect(query.minPricePaise).toBeUndefined();
    expect(query.maxPricePaise).toBeUndefined();
  });

  it('turns the chosen sport and price band into the API fields', () => {
    expect(courtsQuery(place, { sport: 'tennis', price: 'from500' }, 0)).toMatchObject({ sport: 'tennis', minPricePaise: 50_000, maxPricePaise: 100_000 });
    expect(courtsQuery(place, { sport: 'all', price: 'under500' }, 0)).toMatchObject({ maxPricePaise: 50_000 });
    expect(courtsQuery(place, { sport: 'all', price: 'over1000' }, 0).minPricePaise).toBe(100_000);
  });

  it('asks for the page at the offset', () => {
    expect(courtsQuery(place, NO_FILTERS, 40)).toMatchObject({ limit: PAGE_SIZE, offset: 40 });
  });

  it('is accepted by the same schema the API checks it with, for every filter', () => {
    for (const price of PRICE_BAND_KEYS) {
      for (const sport of ['all', 'badminton', 'pickleball'] as const) {
        const result = listCourtsQuerySchema.safeParse(courtsQuery(place, { sport, price }, 20));
        expect(result.success, `${sport} ${price}`).toBe(true);
      }
    }
  });
});

describe('nextOffset', () => {
  it('points at the next page when this one is full', () => {
    expect(nextOffset(page(PAGE_SIZE, 0))).toBe(PAGE_SIZE);
    expect(nextOffset(page(PAGE_SIZE, PAGE_SIZE))).toBe(PAGE_SIZE * 2);
  });

  it('stops when a page comes back short or empty', () => {
    expect(nextOffset(page(PAGE_SIZE - 1, 0))).toBeUndefined();
    expect(nextOffset(page(0, PAGE_SIZE))).toBeUndefined();
  });
});

describe('weekRows', () => {
  const hours = [
    { weekday: 0, opensAt: '08:00', closesAt: '20:00', slotMinutes: 60 },
    { weekday: 1, opensAt: '06:00', closesAt: '22:30', slotMinutes: 60 },
    { weekday: 6, opensAt: '00:00', closesAt: '13:00', slotMinutes: 30 },
  ];

  it('lists Monday first and Sunday last, in 12-hour time', () => {
    const rows = weekRows(hours);
    expect(rows.map((r) => r.day)).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
    expect(rows[0]).toMatchObject({ text: '6:00 am to 10:30 pm', slotMinutes: 60 });
    expect(rows[6]).toMatchObject({ text: '8:00 am to 8:00 pm' });
  });

  it('reads midnight and noon correctly', () => {
    expect(weekRows(hours)[5]!.text).toBe('12:00 am to 1:00 pm');
  });

  it('says Closed for a day with no hours', () => {
    expect(weekRows(hours)[1]).toEqual({ day: 'Tuesday', text: 'Closed' });
    expect(weekRows([]).every((r) => r.text === 'Closed')).toBe(true);
  });
});

describe('priceRange', () => {
  it('shows one price when the range is a single value', () => {
    expect(priceRange(35_000, 35_000)).toBe('₹350');
  });

  it('shows both ends when the price varies', () => {
    expect(priceRange(35_000, 50_000)).toBe('₹350 to ₹500');
    expect(priceRange(40_000, 125_050)).toBe('₹400 to ₹1,250.50');
  });
});
