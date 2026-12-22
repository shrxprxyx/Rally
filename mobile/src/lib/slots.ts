import type { Sport } from '@rally/shared';
import { formatTime } from './format';

// One day of a court's slots, as GET /v1/courts/:id/slots sends them. The API leaves out slots that have already started,
// so a slot is either free or taken here. Times are UTC instants. A slot carries a price for each sport the court offers.
export type SlotDto = { startTime: string; endTime: string; taken: boolean; prices: { sport: Sport; pricePaise: number }[] };
export type SlotsResponse = { date: string; slots: SlotDto[] };

// free: can be chosen. taken: booked, pending or blocked. unpriced: the court has no price for this sport at this time, so it
// cannot be booked for it.
export type SlotStatus = 'free' | 'taken' | 'unpriced';
export type SlotView = { startTime: string; endTime: string; label: string; status: SlotStatus; pricePaise: number | null };

// What the grid draws for the sport the player picked.
export function slotViews(slots: SlotDto[], sport: Sport): SlotView[] {
  return slots.map((slot) => {
    const price = slot.prices.find((p) => p.sport === sport)?.pricePaise ?? null;
    return {
      startTime: slot.startTime,
      endTime: slot.endTime,
      label: formatTime(slot.startTime),
      status: price === null ? 'unpriced' : slot.taken ? 'taken' : 'free',
      pricePaise: price,
    };
  });
}
