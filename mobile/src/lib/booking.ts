import { RULES, type Sport } from '@rally/shared';
import { ApiError } from './apiClient';
import { formatRupees } from './format';
import type { SlotView } from './slots';

// POST /v1/bookings. The slot, the sport and the price are decided by the API: the app sends what the player chose and shows what
// the API answers. Plain TypeScript, tested in booking.spec.ts.
export type BookingStatus = 'held' | 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rejected' | 'expired';
export type BookingDto = {
  id: string;
  courtId: string;
  sport: Sport | null;
  status: BookingStatus;
  startTime: string;
  endTime: string;
  amountPaise: number;
  createdAt: string;
};

export type BookingInput = { courtId: string; sport: Sport; startTime: string; endTime: string };

export const bookingInput = (courtId: string, sport: Sport, slot: Pick<SlotView, 'startTime' | 'endTime'>): BookingInput => ({
  courtId,
  sport,
  startTime: slot.startTime,
  endTime: slot.endTime,
});

// What a request is, for the idempotency key: the same court, sport and time is the same request.
export const bookingRequestId = (input: BookingInput) => `book ${input.courtId} ${input.sport} ${input.startTime}`;

// What went wrong, in terms of what the player can do next.
//   taken     the slot went to someone else (409): pick another time. The slots must be loaded again.
//   balance   the wallet cannot cover it: add money.
//   network   the request got no answer, or the server failed: trying again with the same key is safe.
//   refused   anything else the API turned down (the time has passed, the court no longer offers it, rate limit): pick again.
export type BookingFailure = { kind: 'taken' | 'balance' | 'network' | 'refused'; message: string };

export function classifyBookingError(error: unknown): BookingFailure {
  if (error instanceof ApiError) {
    if (error.code === 'SLOT_TAKEN') return { kind: 'taken', message: 'Someone just booked that slot. Pick another time.' };
    if (error.code === 'INSUFFICIENT_BALANCE') return { kind: 'balance', message: 'Your wallet balance is too low for this booking.' };
    if (error.kind === 'network' || error.kind === 'server') return { kind: 'network', message: error.message };
    return { kind: 'refused', message: error.message };
  }
  return { kind: 'refused', message: 'Something went wrong. Please try again.' };
}

// How much is left after paying, or null when the balance is not known yet.
export const balanceAfter = (balancePaise: number | undefined, pricePaise: number) => (balancePaise === undefined ? null : balancePaise - pricePaise);

// The balance cannot cover the price. The API has the last word, but there is no point asking when it is clear.
export const cannotAfford = (balancePaise: number | undefined, pricePaise: number) => balancePaise !== undefined && balancePaise < pricePaise;

// What to tell the player once the booking exists. A court that approves each booking leaves it pending: the money is already
// taken, and it comes back in full if the owner declines or does not answer in time.
export function bookingOutcome(booking: Pick<BookingDto, 'status' | 'amountPaise'>): { title: string; message: string } {
  if (booking.status === 'pending') {
    return {
      title: 'Waiting for the owner',
      message: `The owner has ${RULES.booking.approvalExpiryMinutes} minutes to approve it. ${formatRupees(booking.amountPaise)} has been taken from your wallet. You get it all back if they decline or do not answer. This is a simulated payment.`,
    };
  }
  return { title: "You're booked", message: `${formatRupees(booking.amountPaise)} was taken from your wallet. This is a simulated payment.` };
}
