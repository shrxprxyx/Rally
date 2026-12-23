import { RULES } from '../constants/rules';

const HOUR_MS = 3_600_000;

// Pure refund rule (SRS 4.1, BKG-4). Money is whole paise (NFR-13).
//   Owner cancels or rejects:            100%
//   Player cancels more than 6h before:  100%
//   Player cancels 2h to 6h before:       50%  (both 6h and 2h exactly count as 50%)
//   Player cancels less than 2h before:    0%
// A 50% refund of an odd amount rounds down to the whole paisa, so the refund never passes the policy.
export function refundAmount(input: {
  startTime: Date;
  cancelledAt: Date;
  cancelledBy: 'player' | 'owner';
  amountPaise: number;
}): number {
  const { startTime, cancelledAt, cancelledBy, amountPaise } = input;
  if (cancelledBy === 'owner') return amountPaise;

  const msBefore = startTime.getTime() - cancelledAt.getTime();
  if (msBefore > RULES.booking.fullRefundHoursBefore * HOUR_MS) return amountPaise;
  if (msBefore >= RULES.booking.partialRefundHoursBefore * HOUR_MS) {
    return Math.floor((amountPaise * RULES.booking.partialRefundPercent) / 100);
  }
  return 0;
}
