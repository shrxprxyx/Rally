import { check, integer, jsonb, pgEnum, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { createdAt, idColumn } from './common.js';
import { bookings } from './bookings.js';
import { profiles } from './profiles.js';

export const walletTransactionTypeEnum = pgEnum('wallet_transaction_type', [
  'top_up',
  'payment',
  'refund',
  'share_payment',
  'share_refund',
]);

// Amounts are whole paise (NFR-13). `balance_paise` is kept in step with the ledger inside
// the same transaction, and the check stops it going negative.
export const wallets = pgTable(
  'wallets',
  {
    id: idColumn(),
    profileId: uuid('profile_id').notNull().unique().references(() => profiles.id),
    balancePaise: integer('balance_paise').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [check('wallets_balance_non_negative', sql`${t.balancePaise} >= 0`)],
).enableRLS();

export const walletTransactions = pgTable(
  'wallet_transactions',
  {
    id: idColumn(),
    walletId: uuid('wallet_id').notNull().references(() => wallets.id),
    bookingId: uuid('booking_id').references(() => bookings.id),
    type: walletTransactionTypeEnum('type').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    // Unique, so money never moves twice (SRS 9, indexes).
    idempotencyKey: text('idempotency_key').notNull().unique(),
    createdAt: createdAt(),
  },
  (t) => [check('wallet_transactions_amount_positive', sql`${t.amountPaise} > 0`)],
).enableRLS();

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    id: idColumn(),
    profileId: uuid('profile_id').notNull().references(() => profiles.id),
    key: text('key').notNull(),
    response: jsonb('response'),
    createdAt: createdAt(),
  },
  (t) => [unique('idempotency_keys_profile_key_unique').on(t.profileId, t.key)],
).enableRLS();
