import { Injectable, NotFoundException } from '@nestjs/common';
import { buildSlots, localParts, weekdayOf, type Slot } from '../bookings/slot-rules.js';
import { priceForSlot } from './pricing.service.js';
import { SlotsRepository } from './slots.repository.js';

type Interval = { startTime: Date; endTime: Date };

// Ranges include their start and exclude their end, so back-to-back slots do not overlap (same rule as the database).
const overlaps = (slot: Slot, taken: Interval[]) => taken.some((t) => t.startTime < slot.end && slot.start < t.endTime);

// DIS-3: the slots of one court on one day. A booking, a pending request and a maintenance block all show as taken.
@Injectable()
export class SlotsService {
  constructor(private readonly repo: SlotsRepository) {}

  async forDate(courtId: string, date: string, now = new Date()) {
    if (!(await this.repo.isVisible(courtId))) throw new NotFoundException('Court not found');

    const weekday = weekdayOf(date);
    const hours = await this.repo.findHours(courtId, weekday);
    // Past slots are not offered, so a slot that has already started is dropped.
    const upcoming = buildSlots(date, hours).filter((s) => s.start > now);
    if (upcoming.length === 0) return { date, slots: [] };

    const [sports, rules, taken] = await Promise.all([
      this.repo.findSports(courtId),
      this.repo.findPriceRules(courtId, weekday),
      this.repo.findTaken(courtId, upcoming[0]!.start, upcoming[upcoming.length - 1]!.end),
    ]);

    const slots = upcoming.map((s) => {
      const startMinutes = localParts(s.start).minutes;
      // One price per sport the court offers. A sport with no price rule for this slot cannot be booked, so it is left out.
      const prices = sports.flatMap((sport) => {
        const pricePaise = priceForSlot(rules, { sport, weekday, startMinutes });
        return pricePaise === undefined ? [] : [{ sport, pricePaise }];
      });
      return { startTime: s.start.toISOString(), endTime: s.end.toISOString(), taken: overlaps(s, taken), prices };
    });
    return { date, slots };
  }
}
