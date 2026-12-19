import { sql } from 'drizzle-orm';
import { customType, timestamp, uuid } from 'drizzle-orm/pg-core';

// Every table has `id` (UUID) and `created_at` (SRS section 9).
export const idColumn = () => uuid('id').primaryKey().default(sql`gen_random_uuid()`);
export const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

// PostGIS point in WGS 84. drizzle-kit quotes this custom type, so after `db:generate` remove the quotes
// around geography(Point, 4326) in the new SQL file by hand.
// Distance queries cast to geography, so one GiST index serves them.
// Write with: sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`.
export const geographyPoint = customType<{ data: string }>({
  dataType: () => 'geography(Point, 4326)',
});
