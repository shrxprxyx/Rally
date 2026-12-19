import { z } from 'zod';
import { RULES } from '../constants/rules';
import { SKILL_MAX, SKILL_MIN, SPORTS } from '../constants/sports';

export const sportSchema = z.enum(SPORTS);
export const skillLevelSchema = z.number().int().min(SKILL_MIN).max(SKILL_MAX);

// Money is whole paise, never decimals (NFR-13).
export const paiseSchema = z.number().int().nonnegative();

// Times are stored in UTC (NFR-12).
export const utcDateTimeSchema = z.iso.datetime();

// "HH:MM" 24-hour wall-clock time, used for opening hours and availability.
export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const weekdaySchema = z.number().int().min(0).max(6);

export const latitudeSchema = z.number().min(-90).max(90);
export const longitudeSchema = z.number().min(-180).max(180);

export const idempotencyKeySchema = z.string().min(8).max(100);

// Lists are paginated, 20 by default (NFR-11).
export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(RULES.pagination.defaultLimit),
  offset: z.coerce.number().int().min(0).default(0),
});
export type Pagination = z.infer<typeof paginationSchema>;
