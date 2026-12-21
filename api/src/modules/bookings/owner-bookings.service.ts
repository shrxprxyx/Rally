import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { OwnerBookingsQuery } from '@rally/shared';
import { BookingsRepository } from './bookings.repository.js';
import { closeWithFullRefund } from './full-refund.js';
import { OwnerBookingsRepository } from './owner-bookings.repository.js';
import { localMidnight } from './slot-rules.js';

const DAY_MS = 86_400_000;

// OWN-7: the bookings of the owner's own courts. Players are shown by name only.
@Injectable()
export class OwnerBookingsService {
  constructor(
    private readonly repo: OwnerBookingsRepository,
    private readonly bookings: BookingsRepository,
  ) {}

  async list(ownerId: string, { courtId, status, date, limit, offset }: OwnerBookingsQuery) {
    // A day is 24 hours in Asia/Kolkata, which has no daylight saving.
    const from = date ? new Date(localMidnight(date)) : undefined;
    const to = from && new Date(from.getTime() + DAY_MS);
    const rows = await this.repo.list({ ownerId, courtId, status, from, to, limit, offset });
    const items = rows.map(({ playerName, ...booking }) => ({ ...booking, player: { name: playerName } }));
    return { items, limit, offset };
  }

  // OWN-8. Only a request that is still waiting can be approved. A booking that expired, was rejected or was cancelled cannot.
  approve(id: string) {
    return this.bookings.transaction(async (tx) => {
      const booking = await this.lockOrFail(tx, id);
      if (booking.status !== 'pending') throw this.notPending(booking.status);
      if (booking.startTime <= new Date()) {
        throw new UnprocessableEntityException({ message: 'This booking has already started', code: 'BOOKING_STARTED' });
      }
      await this.bookings.confirm(tx, id);
      return { ...this.view(booking), status: 'confirmed' as const, refundPaise: 0 };
    });
  }

  // The player gets everything back. Rejecting again returns the same result and refunds nothing more.
  reject(id: string) {
    return this.bookings.transaction(async (tx) => {
      const booking = await this.lockOrFail(tx, id);
      if (booking.status === 'rejected') return { ...this.view(booking), refundPaise: await this.bookings.findRefund(tx, id) };
      if (booking.status !== 'pending') throw this.notPending(booking.status);
      const refundPaise = await closeWithFullRefund(tx, booking, 'rejected');
      return { ...this.view(booking), status: 'rejected' as const, refundPaise };
    });
  }

  // OWN-7. The owner cancels a confirmed booking and the player gets everything back (SRS 4.1). A request still waiting
  // is rejected instead. Cancelling again returns the same result and refunds nothing more, whoever cancelled first.
  cancel(id: string) {
    return this.bookings.transaction(async (tx) => {
      const booking = await this.lockOrFail(tx, id);
      if (booking.status === 'cancelled') return { ...this.view(booking), refundPaise: await this.bookings.findRefund(tx, id) };
      if (booking.status !== 'confirmed') {
        throw new UnprocessableEntityException({ message: `Only a confirmed booking can be cancelled, this one is ${booking.status}`, code: 'BOOKING_NOT_CANCELLABLE' });
      }
      if (booking.startTime <= new Date()) {
        throw new UnprocessableEntityException({ message: 'This booking has already started', code: 'BOOKING_STARTED' });
      }
      const refundPaise = await closeWithFullRefund(tx, booking, 'cancelled');
      return { ...this.view(booking), status: 'cancelled' as const, refundPaise };
    });
  }

  private async lockOrFail(tx: Parameters<BookingsRepository['lock']>[0], id: string) {
    const booking = await this.bookings.lock(tx, id);
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  private notPending(status: string) {
    return new UnprocessableEntityException({ message: `Only a pending booking can be approved or rejected, this one is ${status}`, code: 'BOOKING_NOT_PENDING' });
  }

  private view(b: { id: string; courtId: string; sport: string | null; status: string; startTime: Date; endTime: Date; amountPaise: number }) {
    return { id: b.id, courtId: b.courtId, sport: b.sport, status: b.status, startTime: b.startTime, endTime: b.endTime, amountPaise: b.amountPaise };
  }
}
