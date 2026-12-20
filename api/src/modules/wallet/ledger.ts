import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db/db.module.js';
import { walletTransactions, wallets } from '../../db/schema/index.js';

export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
type EntryType = (typeof walletTransactions.$inferSelect)['type'];

export class InsufficientBalanceError extends Error {}

// Ledger keys. One per money movement, so a retry can never move the same money twice.
export const paymentKey = (bookingId: string) => `payment:${bookingId}`;
export const refundKey = (bookingId: string) => `refund:${bookingId}`;

const CREDITS: ReadonlySet<EntryType> = new Set(['top_up', 'refund', 'share_refund']);

// The only place money moves (SRS 9). It writes a ledger row and changes `wallets.balance_paise` together,
// so run it inside the caller's transaction: if anything later fails, both roll back.
// Returns false when this key was already applied (a retry), and then changes nothing.
// Throws InsufficientBalanceError when a debit would take the balance below zero.
export async function applyEntry(
  tx: Tx,
  entry: { profileId: string; type: EntryType; amountPaise: number; bookingId?: string; idempotencyKey: string },
): Promise<boolean> {
  await tx.insert(wallets).values({ profileId: entry.profileId }).onConflictDoNothing();
  const [wallet] = await tx.select({ id: wallets.id }).from(wallets).where(eq(wallets.profileId, entry.profileId));

  const inserted = await tx
    .insert(walletTransactions)
    .values({
      walletId: wallet!.id,
      bookingId: entry.bookingId,
      type: entry.type,
      amountPaise: entry.amountPaise,
      idempotencyKey: entry.idempotencyKey,
    })
    .onConflictDoNothing({ target: walletTransactions.idempotencyKey })
    .returning({ id: walletTransactions.id });
  if (inserted.length === 0) return false;

  const delta = CREDITS.has(entry.type) ? entry.amountPaise : -entry.amountPaise;
  const updated = await tx
    .update(wallets)
    .set({ balancePaise: sql`${wallets.balancePaise} + ${delta}` })
    .where(and(eq(wallets.id, wallet!.id), sql`${wallets.balancePaise} + ${delta} >= 0`))
    .returning({ id: wallets.id });
  if (updated.length === 0) throw new InsufficientBalanceError();
  return true;
}
