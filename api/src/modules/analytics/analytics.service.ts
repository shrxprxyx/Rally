import { Injectable } from '@nestjs/common';
import type { AnalyticsQuery } from '@rally/shared';
import { localMidnight, type DayHours } from '../bookings/slot-rules.js';
import { datesBetween, minutesBetween, occupancy, revenuePaise, sellableMinutes } from './analytics.js';
import { AnalyticsRepository } from './analytics.repository.js';

const DAY_MS = 86_400_000;
const hoursOf = (minutes: number) => Math.round((minutes / 60) * 100) / 100;

// OWN-9: revenue and occupancy for the owner's own courts, or one of them.
// - A booking belongs to the day it starts on (Asia/Kolkata), and both end dates are included.
// - Revenue counts what players paid minus what they got back (see revenuePaise). Bookings still waiting are not earned yet.
// - Occupancy is confirmed and completed booked hours over sellable hours: the court's operating hours on each day, minus owner blocks.
// - Operating hours are the ones the court has now. Changing them later changes the past figures too, because the old hours are not kept.
@Injectable()
export class AnalyticsService {
  constructor(private readonly repo: AnalyticsRepository) {}

  async summary(ownerId: string, { from, to, courtId }: AnalyticsQuery) {
    const dates = datesBetween(from, to);
    const rangeStart = new Date(localMidnight(from));
    const rangeEnd = new Date(localMidnight(to) + DAY_MS);

    // A court that is not the caller's is simply not among their courts, so the answer is empty rather than an error.
    const ids = await this.repo.courtIds(ownerId, courtId);
    if (ids.length === 0) return this.shape(from, to, 0, 0, 0, 0);

    const [hours, bookings, blocks] = await Promise.all([
      this.repo.hours(ids),
      this.repo.bookingsStartingIn(ids, rangeStart, rangeEnd),
      this.repo.blocksTouching(ids, rangeStart, rangeEnd),
    ]);

    let sellable = 0;
    for (const id of ids) {
      const week: (DayHours | undefined)[] = Array.from({ length: 7 }, () => undefined);
      for (const h of hours.filter((row) => row.courtId === id)) week[h.weekday] = h;
      const courtBlocks = blocks.filter((b) => b.courtId === id).map((b) => ({ start: b.startTime, end: b.endTime }));
      sellable += sellableMinutes(dates, week, courtBlocks);
    }

    const booked = bookings.filter((b) => b.status === 'confirmed' || b.status === 'completed');
    const bookedMinutes = booked.reduce((sum, b) => sum + minutesBetween({ start: b.startTime, end: b.endTime }), 0);
    return this.shape(from, to, ids.length, revenuePaise(bookings), booked.length, bookedMinutes, sellable);
  }

  private shape(from: string, to: string, courts: number, revenue: number, bookedCount: number, bookedMinutes: number, sellable = 0) {
    const ratio = occupancy(bookedMinutes, sellable);
    return {
      from,
      to,
      courts,
      revenuePaise: revenue,
      bookedCount,
      bookedHours: hoursOf(bookedMinutes),
      sellableHours: hoursOf(sellable),
      occupancy: ratio === null ? null : Math.round(ratio * 10_000) / 10_000,
    };
  }
}
