import { Injectable, Logger } from '@nestjs/common';
import { RULES } from '@rally/shared';
import { BookingsRepository } from './bookings.repository.js';
import { closeWithFullRefund } from './full-refund.js';

// A tick handles at most this many, oldest first, so one request stays short. The next tick takes the rest.
const BATCH = 200;

// OWN-8: an owner who never answers must not hold a slot and a player's money for ever.
@Injectable()
export class BookingExpiryService {
  private readonly logger = new Logger(BookingExpiryService.name);

  constructor(private readonly bookings: BookingsRepository) {}

  // Expires every request that has waited `approvalExpiryMinutes` or longer, and refunds the player in full.
  // Each booking is its own transaction, so one that fails never holds up or undoes the others.
  // Safe to run twice, or at the same time as itself: the row is locked and checked again, so it is refunded once.
  async expirePending(now = new Date()): Promise<{ expired: number; failed: number }> {
    const cutoff = new Date(now.getTime() - RULES.booking.approvalExpiryMinutes * 60_000);
    let expired = 0;
    let failed = 0;
    for (const id of await this.bookings.findPendingBefore(cutoff, BATCH)) {
      try {
        if (await this.expireOne(id)) expired += 1;
      } catch (error) {
        failed += 1;
        this.logger.error(`Could not expire booking ${id}: ${String(error)}`);
      }
    }
    return { expired, failed };
  }

  // False when the owner answered, or the player cancelled, while we were looking.
  private expireOne(id: string) {
    return this.bookings.transaction(async (tx) => {
      const booking = await this.bookings.lock(tx, id);
      if (!booking || booking.status !== 'pending') return false;
      await closeWithFullRefund(tx, booking, 'expired');
      return true;
    });
  }
}
