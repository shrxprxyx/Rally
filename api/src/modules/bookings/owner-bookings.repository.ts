import { Inject, Injectable } from '@nestjs/common';
import { type SQL, and, desc, eq, gte, lt } from 'drizzle-orm';
import { DB, type Database } from '../../db/db.module.js';
import { bookings, courts, facilities, profiles } from '../../db/schema/index.js';

type Status = (typeof bookings.$inferSelect)['status'];

export type OwnerBookingFilters = { ownerId: string; courtId?: string; status?: Status; from?: Date; to?: Date; limit: number; offset: number };

// Queries only. The owner id is part of every query, so a booking of someone else's court can never come back.
@Injectable()
export class OwnerBookingsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  // Maintenance blocks are not bookings, so they are left out. Newest start time first, then id, so pages are stable.
  list(f: OwnerBookingFilters) {
    const where: SQL[] = [eq(facilities.ownerId, f.ownerId), eq(bookings.kind, 'booking')];
    if (f.courtId) where.push(eq(bookings.courtId, f.courtId));
    if (f.status) where.push(eq(bookings.status, f.status));
    if (f.from) where.push(gte(bookings.startTime, f.from));
    if (f.to) where.push(lt(bookings.startTime, f.to));
    return this.db
      .select({
        id: bookings.id,
        courtId: bookings.courtId,
        courtName: courts.name,
        sport: bookings.sport,
        status: bookings.status,
        startTime: bookings.startTime,
        endTime: bookings.endTime,
        amountPaise: bookings.amountPaise,
        createdAt: bookings.createdAt,
        playerName: profiles.name,
      })
      .from(bookings)
      .innerJoin(courts, eq(courts.id, bookings.courtId))
      .innerJoin(facilities, eq(facilities.id, courts.facilityId))
      .innerJoin(profiles, eq(profiles.id, bookings.profileId))
      .where(and(...where))
      .orderBy(desc(bookings.startTime), desc(bookings.id))
      .limit(f.limit)
      .offset(f.offset);
  }
}
