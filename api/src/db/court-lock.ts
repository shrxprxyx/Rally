import { sql } from 'drizzle-orm';
import type { Database } from './db.module.js';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

// Take this before inserting into `bookings` for a court, whether it is a booking or a maintenance block.
// The `no_double_booking` constraint decides who wins. The lock only lines requests for one court up:
// without it, two inserts for the same slot wait on each other while checking the constraint, and Postgres
// breaks the deadlock after a second with an error (40P01). With it, the loser gets a clean 23P01 at once.
// The lock is released when the transaction ends. Other courts are not affected.
export function lockCourt(tx: Tx, courtId: string) {
  return tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${courtId}::text, 0))`);
}
