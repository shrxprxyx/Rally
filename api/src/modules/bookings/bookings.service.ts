import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { CreateBookingInput, Pagination } from '@rally/shared';
import { priceForSlot } from '../courts/pricing.service.js';
import { InsufficientBalanceError, applyEntry, refundKey } from '../wallet/ledger.js';
import { BookingsRepository } from './bookings.repository.js';
import { refundAmount } from './refund-policy.js';
import { checkSlot, localParts } from './slot-rules.js';

// Postgres error code for an exclusion constraint violation (the `no_double_booking` constraint).
const EXCLUSION_VIOLATION = '23P01';

// Drizzle wraps driver errors, so the Postgres code can sit on `cause`.
function pgErrorCode(error: unknown): string | undefined {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.cause?.code ?? e?.code;
}

@Injectable()
export class BookingsService {
  constructor(private readonly repo: BookingsRepository) {}

  async create(profileId: string, input: CreateBookingInput) {
    const startTime = new Date(input.startTime);
    const endTime = new Date(input.endTime);

    const { weekday, minutes } = localParts(startTime);
    const [court, sports, hours] = await Promise.all([
      this.repo.findCourt(input.courtId),
      this.repo.findSports(input.courtId),
      this.repo.findHours(input.courtId, weekday),
    ]);
    // Courts of an unverified facility are not visible to players.
    if (!court || court.verificationStatus !== 'verified') throw new NotFoundException('Court not found');
    if (!sports.includes(input.sport)) {
      throw new UnprocessableEntityException({ message: 'This court does not offer that sport', code: 'SPORT_NOT_OFFERED' });
    }
    const problem = checkSlot(startTime, endTime, hours, new Date());
    if (problem) throw new UnprocessableEntityException({ message: 'That slot cannot be booked', code: problem });

    const amountPaise = priceForSlot(await this.repo.findPriceRules(input.courtId, input.sport, weekday), { sport: input.sport, weekday, startMinutes: minutes });
    if (amountPaise === undefined) {
      throw new UnprocessableEntityException({ message: 'This court has no price for that slot', code: 'PRICE_NOT_SET' });
    }

    // No availability check first: two requests could both pass it. The database constraint decides (BKG-2).
    try {
      return await this.repo.insert({
        courtId: input.courtId,
        profileId,
        sport: input.sport,
        status: court.requiresApproval ? 'pending' : 'confirmed',
        startTime,
        endTime,
        amountPaise,
      });
    } catch (error) {
      if (error instanceof InsufficientBalanceError) {
        throw new UnprocessableEntityException({ message: 'Your wallet balance is too low', code: 'INSUFFICIENT_BALANCE' });
      }
      if (pgErrorCode(error) === EXCLUSION_VIOLATION) {
        throw new ConflictException({ message: 'That slot is already taken', code: 'SLOT_TAKEN' });
      }
      throw error;
    }
  }

  async list(profileId: string, { limit, offset }: Pagination) {
    const items = await this.repo.listForProfile(profileId, limit, offset);
    return { items, limit, offset };
  }

  // The player cancels their own booking. Cancelling again returns the same result and refunds nothing more.
  cancel(profileId: string, id: string) {
    return this.repo.transaction(async (tx) => {
      const booking = await this.repo.lockOwn(tx, id, profileId);
      if (!booking) throw new NotFoundException('Booking not found');
      if (booking.status === 'cancelled') return { ...booking, refundPaise: await this.repo.findRefund(tx, id) };
      if (booking.status !== 'pending' && booking.status !== 'confirmed') {
        throw new UnprocessableEntityException({ message: 'This booking cannot be cancelled', code: 'BOOKING_NOT_CANCELLABLE' });
      }

      const now = new Date();
      if (booking.startTime <= now) {
        throw new UnprocessableEntityException({ message: 'This booking has already started', code: 'BOOKING_STARTED' });
      }
      const refundPaise = refundAmount({ startTime: booking.startTime, cancelledAt: now, cancelledBy: 'player', amountPaise: booking.amountPaise });
      const cancelled = await this.repo.markCancelled(tx, id);
      if (refundPaise > 0) {
        await applyEntry(tx, { profileId, type: 'refund', amountPaise: refundPaise, bookingId: id, idempotencyKey: refundKey(id) });
      }
      return { ...cancelled, refundPaise };
    });
  }

  async get(profileId: string, id: string) {
    const booking = await this.repo.findForProfile(id, profileId);
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }
}
