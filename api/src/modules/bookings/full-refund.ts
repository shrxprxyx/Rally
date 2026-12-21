import { eq } from 'drizzle-orm';
import { bookings } from '../../db/schema/index.js';
import { type Tx, applyEntry, refundKey } from '../wallet/ledger.js';

type Closed = 'rejected' | 'cancelled' | 'expired';

// Ends a booking from the owner's side or by timeout, and gives the player all their money back (SRS 4.1).
// The status leaves held/pending/confirmed, so the slot is free again. Run it inside the caller's transaction,
// on a booking row that is locked and still in the status the caller expects. The ledger key makes a retry refund nothing more.
export async function closeWithFullRefund(tx: Tx, booking: { id: string; profileId: string; amountPaise: number }, status: Closed): Promise<number> {
  await tx.update(bookings).set({ status }).where(eq(bookings.id, booking.id));
  if (booking.amountPaise > 0) {
    await applyEntry(tx, {
      profileId: booking.profileId,
      type: 'refund',
      amountPaise: booking.amountPaise,
      bookingId: booking.id,
      idempotencyKey: refundKey(booking.id),
    });
  }
  return booking.amountPaise;
}
