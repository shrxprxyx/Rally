import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, lte } from 'drizzle-orm';
import { lockCourt } from '../../db/court-lock.js';
import { DB, type Database } from '../../db/db.module.js';
import { bookings, courts, courtSports, facilities, operatingHours, priceRules, walletTransactions } from '../../db/schema/index.js';
import { applyEntry, paymentKey, refundKey, type Tx } from '../wallet/ledger.js';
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

// What the player's own list and details show: the booking plus the court's name, so the app does not ask for each court.
const bookingWithCourt = { ...bookingColumns, courtName: courts.name };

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

  // The court's price rules for one sport and weekday. The service picks the price with priceForSlot().
  findPriceRules(courtId: string, sport: Sport, weekday: number) {
    return this.db
      .select({ sport: priceRules.sport, weekday: priceRules.weekday, startTime: priceRules.startTime, endTime: priceRules.endTime, pricePaise: priceRules.pricePaise })
      .from(priceRules)
      .where(and(eq(priceRules.courtId, courtId), eq(priceRules.sport, sport), eq(priceRules.weekday, weekday)));
  }

  // The `no_double_booking` constraint decides who wins, after lockCourt() lines requests for the court up.
  // The booking is inserted first and paid for second, in the same transaction. A request that loses the slot
  // fails at the insert and never touches the wallet. A low balance rolls the booking back (InsufficientBalanceError).
  insert(values: {
    courtId: string;
    profileId: string;
    sport: Sport;
    status: BookingStatus;
    startTime: Date;
    endTime: Date;
    amountPaise: number;
  }) {
    return this.db.transaction(async (tx) => {
      await lockCourt(tx, values.courtId);
      const [row] = await tx.insert(bookings).values({ ...values, kind: 'booking' }).returning(bookingColumns);
      if (values.amountPaise > 0) {
        await applyEntry(tx, {
          profileId: values.profileId,
          type: 'payment',
          amountPaise: values.amountPaise,
          bookingId: row!.id,
          idempotencyKey: paymentKey(row!.id),
        });
      }
      return row!;
    });
  }

  transaction<T>(run: (tx: Tx) => Promise<T>) {
    return this.db.transaction(run);
  }

  // Locks the player's own booking row, so two cancels of one booking line up instead of both refunding.
  async lockOwn(tx: Tx, id: string, profileId: string) {
    const [row] = await tx
      .select(bookingColumns)
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.profileId, profileId), eq(bookings.kind, 'booking')))
      .for('update');
    return row;
  }

  // Locks any booking row, so approve, reject, cancel and expiry of one booking line up instead of all acting.
  async lock(tx: Tx, id: string) {
    const [row] = await tx
      .select({
        id: bookings.id,
        courtId: bookings.courtId,
        profileId: bookings.profileId,
        sport: bookings.sport,
        status: bookings.status,
        startTime: bookings.startTime,
        endTime: bookings.endTime,
        amountPaise: bookings.amountPaise,
      })
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.kind, 'booking')))
      .for('update');
    return row;
  }

  async confirm(tx: Tx, id: string) {
    await tx.update(bookings).set({ status: 'confirmed' }).where(eq(bookings.id, id));
  }

  // Requests that have waited since `cutoff` or longer, oldest first. A plain read: each one is locked and checked again before it changes.
  async findPendingBefore(cutoff: Date, limit: number): Promise<string[]> {
    const rows = await this.db
      .select({ id: bookings.id })
      .from(bookings)
      .where(and(eq(bookings.kind, 'booking'), eq(bookings.status, 'pending'), lte(bookings.createdAt, cutoff)))
      .orderBy(asc(bookings.createdAt), asc(bookings.id))
      .limit(limit);
    return rows.map((r) => r.id);
  }

  async markCancelled(tx: Tx, id: string) {
    const [row] = await tx.update(bookings).set({ status: 'cancelled' }).where(eq(bookings.id, id)).returning(bookingColumns);
    return row!;
  }

  async findRefund(tx: Tx, bookingId: string): Promise<number> {
    const [row] = await tx
      .select({ amountPaise: walletTransactions.amountPaise })
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, refundKey(bookingId)));
    return row?.amountPaise ?? 0;
  }

  // Players see their own bookings, not the maintenance blocks an owner creates.
  listForProfile(profileId: string, limit: number, offset: number) {
    return this.db
      .select(bookingWithCourt)
      .from(bookings)
      .innerJoin(courts, eq(courts.id, bookings.courtId))
      .where(and(eq(bookings.profileId, profileId), eq(bookings.kind, 'booking')))
      .orderBy(desc(bookings.startTime), desc(bookings.id))
      .limit(limit)
      .offset(offset);
  }

  async findForProfile(id: string, profileId: string) {
    const [row] = await this.db
      .select(bookingWithCourt)
      .from(bookings)
      .innerJoin(courts, eq(courts.id, bookings.courtId))
      .where(and(eq(bookings.id, id), eq(bookings.profileId, profileId), eq(bookings.kind, 'booking')));
    return row;
  }
}
