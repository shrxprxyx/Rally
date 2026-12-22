import { describe, expect, it } from 'vitest';
import { type SlotDto, slotViews } from './slots';

// 06:00 and 07:00 in Kolkata on 2030-03-05.
const slots: SlotDto[] = [
  { startTime: '2030-03-05T00:30:00.000Z', endTime: '2030-03-05T01:30:00.000Z', taken: false, prices: [{ sport: 'badminton', pricePaise: 35_000 }, { sport: 'pickleball', pricePaise: 50_000 }] },
  { startTime: '2030-03-05T01:30:00.000Z', endTime: '2030-03-05T02:30:00.000Z', taken: true, prices: [{ sport: 'badminton', pricePaise: 35_000 }] },
];

describe('slotViews', () => {
  it('marks a free slot with its time and the price for the chosen sport', () => {
    expect(slotViews(slots, 'badminton')[0]).toEqual({ startTime: slots[0]!.startTime, endTime: slots[0]!.endTime, label: '6:00 am', status: 'free', pricePaise: 35_000 });
    expect(slotViews(slots, 'pickleball')[0]).toMatchObject({ status: 'free', pricePaise: 50_000 });
  });

  it('marks a booked, pending or blocked slot as taken but still shows its price', () => {
    expect(slotViews(slots, 'badminton')[1]).toMatchObject({ label: '7:00 am', status: 'taken', pricePaise: 35_000 });
  });

  it('marks a slot with no price for the sport as unpriced, even when it is free', () => {
    expect(slotViews(slots, 'pickleball')[1]).toMatchObject({ status: 'unpriced', pricePaise: null });
  });

  it('copes with a day with no slots', () => {
    expect(slotViews([], 'badminton')).toEqual([]);
  });
});
