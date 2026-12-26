import { RULES, type Sport } from '@rally/shared';
import type { BadgeTone } from '../components/ui';
import type { BookingStatus } from './booking';
import { statusBadge } from './bookings';
import { formatDateTime, formatRupees, formatTime } from './format';

// The owner's view of bookings on their own courts, and the three things they can do to one. Plain TypeScript, tested in
// ownerBookings.spec.ts.
export type OwnerBookingItem = {
  id: string;
  courtId: string;
  courtName: string;
  sport: Sport | null;
  status: BookingStatus;
  startTime: string;
  endTime: string;
  amountPaise: number;
  createdAt: string;
  player: { name: string };
};
export type OwnerBookingsPage = { items: OwnerBookingItem[]; limit: number; offset: number };

export type OwnerAction = 'approve' | 'reject' | 'cancel';
// What POST /owner/bookings/:id/:action answers.
export type OwnerActionResult = { id: string; status: BookingStatus; refundPaise: number };

// The same badges the player sees, except a request waiting for an answer is waiting for the owner, so it says "for you".
export function ownerStatusBadge(status: BookingStatus): { label: string; tone: BadgeTone } {
  return status === 'pending' ? { label: 'Waiting for you', tone: 'warning' } : statusBadge(status);
}

export type StatusFilter = BookingStatus | 'all';
export const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Waiting for you' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'rejected', label: 'Declined' },
  { value: 'expired', label: 'No answer' },
];

export type OwnerFilters = { status: StatusFilter; date: 'any' | string; courtId: 'all' | string };
export const NO_FILTERS: OwnerFilters = { status: 'all', date: 'any', courtId: 'all' };
export const isFiltered = (f: OwnerFilters) => f.status !== 'all' || f.date !== 'any' || f.courtId !== 'all';

// The query string for GET /v1/owner/bookings. A filter left on "all" or "any" is not sent.
export function bookingsQuery(f: OwnerFilters, offset: number, limit = RULES.pagination.defaultLimit) {
  return {
    limit,
    offset,
    ...(f.status !== 'all' && { status: f.status }),
    ...(f.date !== 'any' && { date: f.date }),
    ...(f.courtId !== 'all' && { courtId: f.courtId }),
  };
}

// What the owner can do now. The API refuses to accept a request or cancel a booking that has started, and only a waiting
// request can be declined, so those buttons are not offered.
export function actionsFor(b: Pick<OwnerBookingItem, 'status' | 'startTime'>, now: Date): OwnerAction[] {
  const future = new Date(b.startTime) > now;
  if (b.status === 'pending') return future ? ['reject', 'approve'] : ['reject'];
  if (b.status === 'confirmed' && future) return ['cancel'];
  return [];
}

// A request waits RULES.booking.approvalExpiryMinutes for an answer, counted from when the player booked.
export const answerBy = (b: Pick<OwnerBookingItem, 'createdAt'>) => new Date(new Date(b.createdAt).getTime() + RULES.booking.approvalExpiryMinutes * 60_000);

export function answerNote(b: Pick<OwnerBookingItem, 'status' | 'createdAt'>, now: Date): string | null {
  if (b.status !== 'pending') return null;
  const deadline = answerBy(b);
  return deadline > now ? `Answer by ${formatTime(deadline)}` : 'Time to answer has run out';
}

type Copy = { title: string; body: (b: OwnerBookingItem) => string; confirm: string; danger: boolean; done: (b: OwnerBookingItem, r: OwnerActionResult) => string };

// Every refund here is in full (SRS 4.1), and the sheet says so before the owner confirms.
export const ACTION_COPY: Record<OwnerAction, Copy> = {
  approve: {
    title: 'Accept this booking?',
    body: (b) => `${b.player.name} has paid ${formatRupees(b.amountPaise)}. Accepting confirms the slot for them.`,
    confirm: 'Accept booking',
    danger: false,
    done: (b) => `Accepted. The slot is confirmed for ${b.player.name}.`,
  },
  reject: {
    title: 'Decline this booking?',
    body: (b) => `${b.player.name} gets the full ${formatRupees(b.amountPaise)} back right away, and the slot opens for others.`,
    confirm: 'Decline booking',
    danger: true,
    done: (b, r) => `Declined. ${formatRupees(r.refundPaise)} went back to ${b.player.name}.`,
  },
  cancel: {
    title: 'Cancel this booking?',
    body: (b) => `${b.player.name} gets the full ${formatRupees(b.amountPaise)} back, however close the start is. This cannot be undone, and the slot opens for others.`,
    confirm: 'Cancel booking',
    danger: true,
    done: (b, r) => `Cancelled. ${formatRupees(r.refundPaise)} went back to ${b.player.name}.`,
  },
};

export const bookingWhen = (b: Pick<OwnerBookingItem, 'startTime' | 'endTime'>) => `${formatDateTime(b.startTime)} to ${formatTime(b.endTime)}`;
