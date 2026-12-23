import { RULES, refundAmount } from '@rally/shared';
import type { BadgeTone } from '../components/ui';
import type { BookingDto, BookingStatus } from './booking';
import { formatRupees } from './format';

// GET /v1/bookings and /v1/bookings/:id: the booking plus the court's name. Plain TypeScript, tested in bookings.spec.ts.
export type BookingItem = BookingDto & { courtName: string };
export type BookingsPage = { items: BookingItem[]; limit: number; offset: number };
// POST /v1/bookings/:id/cancel: the cancelled booking and what went back to the wallet.
export type CancelResult = BookingDto & { refundPaise: number };

type Timed = Pick<BookingDto, 'status' | 'startTime' | 'endTime'>;

// A booking is upcoming until it has ended, as long as it is still alive. Cancelled, declined and expired ones are past at once,
// so a cancelled booking moves out of Upcoming the moment it is cancelled.
const ALIVE: ReadonlySet<BookingStatus> = new Set(['held', 'pending', 'confirmed']);
export const isUpcoming = (b: Timed, now: Date) => ALIVE.has(b.status) && new Date(b.endTime) > now;

// Upcoming soonest first, past latest first. The API sends latest first, which is right for past only.
export function splitBookings(items: BookingItem[], now: Date): { upcoming: BookingItem[]; past: BookingItem[] } {
  const upcoming = items.filter((b) => isUpcoming(b, now)).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const past = items.filter((b) => !isUpcoming(b, now));
  return { upcoming, past };
}

// The API only cancels a booking that is pending or confirmed and has not started.
export const canCancel = (b: Timed, now: Date) => (b.status === 'pending' || b.status === 'confirmed') && new Date(b.startTime) > now;

const STATUS: Record<BookingStatus, { label: string; tone: BadgeTone }> = {
  held: { label: 'Held', tone: 'neutral' },
  pending: { label: 'Waiting for owner', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'success' },
  completed: { label: 'Completed', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  rejected: { label: 'Declined', tone: 'danger' },
  expired: { label: 'No answer', tone: 'danger' },
};
export const statusBadge = (status: BookingStatus) => STATUS[status];

// What the player gets back if they cancel now. It is the API's own rule (refundAmount in @rally/shared), so the figure shown
// before confirming is the figure the API refunds, unless the clock crosses 6 hours or 2 hours before the start in between.
export const refundIfCancelled = (b: Pick<BookingDto, 'startTime' | 'amountPaise'>, now: Date) =>
  refundAmount({ startTime: new Date(b.startTime), cancelledAt: now, cancelledBy: 'player', amountPaise: b.amountPaise });

// The line under the refund amount: which part of the policy applies.
export function refundReason(b: Pick<BookingDto, 'startTime' | 'amountPaise'>, now: Date): string {
  const refund = refundIfCancelled(b, now);
  if (refund === b.amountPaise) return `More than ${RULES.booking.fullRefundHoursBefore} hours before the start, so you get everything back.`;
  if (refund === 0) return `Less than ${RULES.booking.partialRefundHoursBefore} hours before the start, so nothing is refunded.`;
  return `Between ${RULES.booking.partialRefundHoursBefore} and ${RULES.booking.fullRefundHoursBefore} hours before the start, so ${RULES.booking.partialRefundPercent}% is refunded.`;
}

// After cancelling: what went back, in words.
export const cancelledMessage = (refundPaise: number) =>
  refundPaise > 0 ? `${formatRupees(refundPaise)} went back to your wallet. This is a simulated payment.` : 'Nothing was refunded.';
