import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, inArray, lt } from 'drizzle-orm';
import { DB, type Database } from '../../db/db.module.js';
import { bookings, courts, courtSports, facilities, operatingHours, priceRules } from '../../db/schema/index.js';
import type { DayHours } from '../bookings/slot-rules.js';

// Queries only. The service decides what a slot looks like.
@Injectable()
export class SlotsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  // Players only see courts of verified facilities.
  async isVisible(courtId: string) {
    const [row] = await this.db
      .select({ id: courts.id })
      .from(courts)
      .innerJoin(facilities, eq(facilities.id, courts.facilityId))
      .where(and(eq(courts.id, courtId), eq(facilities.verificationStatus, 'verified')));
    return row !== undefined;
  }

  async findHours(courtId: string, weekday: number): Promise<DayHours | undefined> {
    const [row] = await this.db
      .select({ opensAt: operatingHours.opensAt, closesAt: operatingHours.closesAt, slotMinutes: operatingHours.slotMinutes })
      .from(operatingHours)
      .where(and(eq(operatingHours.courtId, courtId), eq(operatingHours.weekday, weekday)));
    return row;
  }

  async findSports(courtId: string) {
    const rows = await this.db.select({ sport: courtSports.sport }).from(courtSports).where(eq(courtSports.courtId, courtId));
    return rows.map((r) => r.sport);
  }

  findPriceRules(courtId: string, weekday: number) {
    return this.db
      .select({ sport: priceRules.sport, weekday: priceRules.weekday, startTime: priceRules.startTime, endTime: priceRules.endTime, pricePaise: priceRules.pricePaise })
      .from(priceRules)
      .where(and(eq(priceRules.courtId, courtId), eq(priceRules.weekday, weekday)));
  }

  // Bookings and maintenance blocks that overlap [from, to), the same statuses the database constraint counts.
  findTaken(courtId: string, from: Date, to: Date) {
    return this.db
      .select({ startTime: bookings.startTime, endTime: bookings.endTime })
      .from(bookings)
      .where(
        and(
          eq(bookings.courtId, courtId),
          inArray(bookings.status, ['held', 'pending', 'confirmed']),
          lt(bookings.startTime, to),
          gt(bookings.endTime, from),
        ),
      );
  }
}
