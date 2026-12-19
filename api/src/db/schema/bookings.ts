import { check, index, integer, pgEnum, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { createdAt, idColumn } from './common.js';
import { courts, sportEnum } from './courts.js';
import { profiles } from './profiles.js';

export const bookingKindEnum = pgEnum('booking_kind', ['booking', 'maintenance']);
export const bookingStatusEnum = pgEnum('booking_status', [
  'held',
  'pending',
  'confirmed',
  'completed',
  'cancelled',
  'rejected',
  'expired',
]);

// Maintenance blocks live here too, so one constraint stops every overlap (SRS 9).
// The `no_double_booking` exclusion constraint is added in a custom migration.
export const bookings = pgTable(
  'bookings',
  {
    id: idColumn(),
    courtId: uuid('court_id').notNull().references(() => courts.id),
    // The player for a booking, the owner for a maintenance block.
    profileId: uuid('profile_id').notNull().references(() => profiles.id),
    kind: bookingKindEnum('kind').notNull().default('booking'),
    sport: sportEnum('sport'),
    status: bookingStatusEnum('status').notNull(),
    startTime: timestamp('start_time', { withTimezone: true }).notNull(),
    endTime: timestamp('end_time', { withTimezone: true }).notNull(),
    amountPaise: integer('amount_paise').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    check('bookings_time_order', sql`${t.startTime} < ${t.endTime}`),
    index('bookings_profile_idx').on(t.profileId, t.startTime),
    index('bookings_court_time_idx').on(t.courtId, t.startTime),
  ],
).enableRLS();
