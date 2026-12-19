import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { DB, type Database } from '../../db/db.module.js';
import { bookings, courts, courtSports, facilities, operatingHours } from '../../db/schema/index.js';
import type { DayHours } from './slot-rules.js';

type Sport = (typeof courtSports.$inferSelect)['sport'];
type BookingStatus = (typeof bookings.$inferSelect)['status'];

const bookingColumns = {
  id: bookings.id,
  courtId: bookings.courtId,
  sport: bookings.sport,
  status: bookings.status,
  startTime: bookings.startTime,
  endTime: bookings.endTime,
  amountPaise: bookings.amountPaise,
  createdAt: bookings.createdAt,
};

// Queries only. Every business decision lives in the service.
@Injectable()
export class BookingsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async findCourt(courtId: string) {
    const [court] = await this.db
      .select({
        requiresApproval: courts.requiresApproval,
        verificationStatus: facilities.verificationStatus,
      })
      .from(courts)
      .innerJoin(facilities, eq(facilities.id, courts.facilityId))
      .where(eq(courts.id, courtId));
    return court;
  }

  async findSports(courtId: string): Promise<Sport[]> {
    const rows = await this.db.select({ sport: courtSports.sport }).from(courtSports).where(eq(courtSports.courtId, courtId));
    return rows.map((r) => r.sport);
  }

  async findHours(courtId: string, weekday: number): Promise<DayHours | undefined> {
    const [row] = await this.db
      .select({
        opensAt: operatingHours.opensAt,
        closesAt: operatingHours.closesAt,
        slotMinutes: operatingHours.slotMinutes,
      })
      .from(operatingHours)
      .where(and(eq(operatingHours.courtId, courtId), eq(operatingHours.weekday, weekday)));
    return row;
  }

  // The `no_double_booking` constraint decides who wins. The lock only lines requests for one court up:
  // without it, two inserts for the same slot wait on each other while checking the constraint, and Postgres
  // breaks the deadlock after a second with an error (40P01). With it, the loser gets a clean 23P01 at once.
  // The lock is released when the transaction ends. Other courts are not affected.
  insert(values: { courtId: string; profileId: string; sport: Sport; status: BookingStatus; startTime: Date; endTime: Date }) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${values.courtId}::text, 0))`);
      const [row] = await tx.insert(bookings).values({ ...values, kind: 'booking' }).returning(bookingColumns);
      return row!;
    });
  }

  // Players see their own bookings, not the maintenance blocks an owner creates.
  listForProfile(profileId: string, limit: number, offset: number) {
    return this.db
      .select(bookingColumns)
      .from(bookings)
      .where(and(eq(bookings.profileId, profileId), eq(bookings.kind, 'booking')))
      .orderBy(desc(bookings.startTime), desc(bookings.id))
      .limit(limit)
      .offset(offset);
  }

  async findForProfile(id: string, profileId: string) {
    const [row] = await this.db
      .select(bookingColumns)
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.profileId, profileId), eq(bookings.kind, 'booking')));
    return row;
  }
}
