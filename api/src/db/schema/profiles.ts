import { index, pgEnum, pgTable, text } from 'drizzle-orm/pg-core';
import { createdAt, geographyPoint } from './common.js';
import { uuid } from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('role', ['player', 'court_owner']);

// `id` is the Supabase login ID, so it has no default.
export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').primaryKey(),
    role: roleEnum('role').notNull(),
    name: text('name').notNull(),
    photoPath: text('photo_path'),
    homeLocation: geographyPoint('home_location'),
    createdAt: createdAt(),
  },
  (t) => [index('profiles_home_location_gist').using('gist', t.homeLocation)],
).enableRLS();
