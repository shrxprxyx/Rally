import { describe, expect, it } from 'vitest';
import { type PriceRuleRow, priceForSlot, summarizePrices } from './pricing.service.js';

const rule = (over: Partial<PriceRuleRow> = {}): PriceRuleRow => ({
  sport: 'badminton',
  weekday: 1,
  startTime: '06:00',
  endTime: '12:00',
  pricePaise: 30_000,
  ...over,
});
const at = (hour: number, minute = 0, over: { sport?: string; weekday?: number } = {}) => ({
  sport: 'badminton',
  weekday: 1,
  startMinutes: hour * 60 + minute,
  ...over,
});

describe('priceForSlot', () => {
  const rules = [rule(), rule({ startTime: '12:00', endTime: '22:00', pricePaise: 50_000 })];

  it('prices a slot by the rule that covers its start', () => {
    expect(priceForSlot(rules, at(8))).toBe(30_000);
    expect(priceForSlot(rules, at(15))).toBe(50_000);
  });

  describe('hour boundaries', () => {
    it('includes the start of a rule', () => {
      expect(priceForSlot(rules, at(6))).toBe(30_000);
      expect(priceForSlot(rules, at(12))).toBe(50_000);
    });

    it('excludes the end of a rule, so touching ranges do not clash', () => {
      expect(priceForSlot(rules, at(11, 59))).toBe(30_000);
      expect(priceForSlot(rules, at(12, 0))).toBe(50_000);
      expect(priceForSlot(rules, at(22))).toBeUndefined();
    });

    it('has no price just before the first rule', () => {
      expect(priceForSlot(rules, at(5, 59))).toBeUndefined();
    });

    it('decides a slot that straddles a boundary by the minute it starts', () => {
      expect(priceForSlot(rules, at(11, 30))).toBe(30_000);
    });
  });

  it('only matches the same sport and weekday', () => {
    expect(priceForSlot(rules, at(8, 0, { sport: 'tennis' }))).toBeUndefined();
    expect(priceForSlot(rules, at(8, 0, { weekday: 2 }))).toBeUndefined();
  });

  it('keeps separate prices for each sport and weekday', () => {
    const all = [
      rule({ pricePaise: 30_000 }),
      rule({ sport: 'tennis', pricePaise: 80_000 }),
      rule({ weekday: 0, pricePaise: 45_000 }),
    ];
    expect(priceForSlot(all, at(8))).toBe(30_000);
    expect(priceForSlot(all, at(8, 0, { sport: 'tennis' }))).toBe(80_000);
    expect(priceForSlot(all, at(8, 0, { weekday: 0 }))).toBe(45_000);
  });

  it('accepts the HH:MM:SS times Postgres returns', () => {
    expect(priceForSlot([rule({ startTime: '06:00:00', endTime: '12:00:00' })], at(11, 59))).toBe(30_000);
    expect(priceForSlot([rule({ startTime: '06:00:00', endTime: '12:00:00' })], at(12))).toBeUndefined();
  });

  it('allows a free slot', () => {
    expect(priceForSlot([rule({ pricePaise: 0 })], at(8))).toBe(0);
  });

  it('returns undefined when there are no rules', () => {
    expect(priceForSlot([], at(8))).toBeUndefined();
  });

  describe('overlapping rules in old data', () => {
    const overlapping = [rule({ startTime: '06:00', endTime: '22:00', pricePaise: 30_000 }), rule({ startTime: '18:00', endTime: '22:00', pricePaise: 60_000 })];

    it('uses the rule that starts latest, whatever the order', () => {
      expect(priceForSlot(overlapping, at(19))).toBe(60_000);
      expect(priceForSlot([...overlapping].reverse(), at(19))).toBe(60_000);
      expect(priceForSlot(overlapping, at(10))).toBe(30_000);
    });
  });
});

describe('summarizePrices', () => {
  it('gives the lowest and highest price per sport, sorted by sport', () => {
    const rules = [
      rule({ sport: 'tennis', pricePaise: 90_000 }),
      rule({ sport: 'badminton', pricePaise: 40_000 }),
      rule({ sport: 'badminton', pricePaise: 60_000 }),
      rule({ sport: 'badminton', pricePaise: 50_000 }),
    ];
    expect(summarizePrices(rules)).toEqual([
      { sport: 'badminton', fromPaise: 40_000, toPaise: 60_000 },
      { sport: 'tennis', fromPaise: 90_000, toPaise: 90_000 },
    ]);
  });

  it('returns an empty list when there are no rules', () => {
    expect(summarizePrices([])).toEqual([]);
  });
});
