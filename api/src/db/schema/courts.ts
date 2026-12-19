import { boolean, index, integer, pgEnum, pgTable, primaryKey, text, time, unique, uuid, smallint } from 'drizzle-orm/pg-core';
import { SPORTS } from '@rally/shared';
import { createdAt, idColumn } from './common.js';
import { facilities } from './facilities.js';

export const sportEnum = pgEnum('sport', SPORTS);

export const courts = pgTable(
  'courts',
  {
    id: idColumn(),
    facilityId: uuid('facility_id').notNull().references(() => facilities.id),
    name: text('name').notNull(),
    description: text('description'),
    // OWN-8: when on, bookings start as `pending` until the owner approves.
    requiresApproval: boolean('requires_approval').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('courts_facility_idx').on(t.facilityId)],
).enableRLS();

export const courtSports = pgTable(
  'court_sports',
  {
    courtId: uuid('court_id').notNull().references(() => courts.id),
    sport: sportEnum('sport').notNull(),
  },
  (t) => [primaryKey({ columns: [t.courtId, t.sport] })],
).enableRLS();

export const courtImages = pgTable(
  'court_images',
  {
    id: idColumn(),
    courtId: uuid('court_id').notNull().references(() => courts.id),
    path: text('path').notNull(),
    position: integer('position').notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique('court_images_court_position_unique').on(t.courtId, t.position)],
).enableRLS();

// Wall-clock times in Asia/Kolkata (NFR-12). `slot_minutes` follows the shared schema.
export const operatingHours = pgTable(
  'operating_hours',
  {
    id: idColumn(),
    courtId: uuid('court_id').notNull().references(() => courts.id),
    weekday: smallint('weekday').notNull(),
    opensAt: time('opens_at').notNull(),
    closesAt: time('closes_at').notNull(),
    slotMinutes: smallint('slot_minutes').notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique('operating_hours_court_weekday_unique').on(t.courtId, t.weekday)],
).enableRLS();

export const priceRules = pgTable(
  'price_rules',
  {
    id: idColumn(),
    courtId: uuid('court_id').notNull().references(() => courts.id),
    sport: sportEnum('sport').notNull(),
    weekday: smallint('weekday').notNull(),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    pricePaise: integer('price_paise').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('price_rules_court_idx').on(t.courtId, t.sport, t.weekday)],
).enableRLS();
