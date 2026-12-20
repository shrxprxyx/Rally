import { sql } from 'drizzle-orm';
import { check, smallint, unique, uuid, pgTable } from 'drizzle-orm/pg-core';
import { sportEnum } from './courts.js';
import { createdAt, idColumn } from './common.js';
import { profiles } from './profiles.js';

// One row per sport a player plays, with a skill level from 1 to 5 (ACC-3).
export const playerSports = pgTable(
  'player_sports',
  {
    id: idColumn(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id),
    sport: sportEnum('sport').notNull(),
    skillLevel: smallint('skill_level').notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique('player_sports_profile_sport_unique').on(t.profileId, t.sport), check('player_sports_skill_level_range', sql`${t.skillLevel} BETWEEN 1 AND 5`)],
).enableRLS();
