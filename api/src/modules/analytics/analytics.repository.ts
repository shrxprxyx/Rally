import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, gte, inArray, lt, sql } from 'drizzle-orm';
import { DB, type Database } from '../../db/db.module.js';
import { bookings, courts, facilities, operatingHours } from '../../db/schema/index.js';
import type { DayHours } from '../bookings/slot-rules.js';

// Queries only. Every query starts from the owner's own courts, so another owner's numbers can never be mixed in.
@Injectable()
export class AnalyticsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async courtIds(ownerId: string, courtId?: string): Promise<string[]> {
    const rows = await this.db
      .select({ id: courts.id })
      .from(courts)
      .innerJoin(facilities, eq(facilities.id, courts.facilityId))
      .where(and(eq(facilities.ownerId, ownerId), courtId ? eq(courts.id, courtId) : undefined));
    return rows.map((r) => r.id);
  }

  async hours(courtIds: string[]): Promise<(DayHours & { courtId: string; weekday: number })[]> {
    return this.db
      .select({
        courtId: operatingHours.courtId,
        weekday: operatingHours.weekday,
        opensAt: operatingHours.opensAt,
        closesAt: operatingHours.closesAt,
        slotMinutes: operatingHours.slotMinutes,
      })
      .from(operatingHours)
      .where(inArray(operatingHours.courtId, courtIds));
  }

  // Bookings that start in [from, to), with what was refunded on each. The refund is read from the ledger, the one place money moves.
  bookingsStartingIn(courtIds: string[], from: Date, to: Date) {
    return this.db
      .select({
        status: bookings.status,
        amountPaise: bookings.amountPaise,
        startTime: bookings.startTime,
        endTime: bookings.endTime,
        // `bookings.id` is written out because drizzle leaves the table name off a column in a one-table select, and a bare
        // `id` inside this subquery would mean the wallet transaction's own id.
        refundPaise: sql<number>`coalesce((select sum(wt.amount_paise) from wallet_transactions wt where wt.booking_id = bookings.id and wt.type = 'refund'), 0)::int`,
      })
      .from(bookings)
      .where(and(inArray(bookings.courtId, courtIds), eq(bookings.kind, 'booking'), gte(bookings.startTime, from), lt(bookings.startTime, to)));
  }

  // Maintenance blocks that touch [from, to).
  blocksTouching(courtIds: string[], from: Date, to: Date) {
    return this.db
      .select({ courtId: bookings.courtId, startTime: bookings.startTime, endTime: bookings.endTime })
      .from(bookings)
      .where(and(inArray(bookings.courtId, courtIds), eq(bookings.kind, 'maintenance'), lt(bookings.startTime, to), gt(bookings.endTime, from)));
  }
}
