import { index, pgEnum, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, geographyPoint, idColumn } from './common.js';
import { profiles } from './profiles.js';

export const verificationStatusEnum = pgEnum('verification_status', ['pending', 'verified', 'rejected']);

export const facilities = pgTable(
  'facilities',
  {
    id: idColumn(),
    ownerId: uuid('owner_id').notNull().references(() => profiles.id),
    name: text('name').notNull(),
    address: text('address').notNull(),
    description: text('description'),
    location: geographyPoint('location').notNull(),
    verificationStatus: verificationStatusEnum('verification_status').notNull().default('pending'),
    // Set by the developer in the Supabase dashboard when rejecting (SRS 8.3).
    rejectionReason: text('rejection_reason'),
    createdAt: createdAt(),
  },
  (t) => [
    index('facilities_location_gist').using('gist', t.location),
    index('facilities_owner_idx').on(t.ownerId),
  ],
).enableRLS();
