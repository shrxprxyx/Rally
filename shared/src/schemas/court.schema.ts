import { z } from 'zod';
import {
  paiseSchema,
  sportSchema,
  timeOfDaySchema,
  utcDateTimeSchema,
  weekdaySchema,
} from './common';

export const createCourtSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(2000).optional(),
  sports: z.array(sportSchema).min(1),
});

export const updateCourtSchema = createCourtSchema.partial();

export const operatingHoursSchema = z
  .object({
    weekday: weekdaySchema,
    opensAt: timeOfDaySchema,
    closesAt: timeOfDaySchema,
    slotMinutes: z.number().int().min(15).max(240),
  })
  .refine((h) => h.opensAt < h.closesAt, { message: 'opensAt must be before closesAt' });

export const setHoursSchema = z.object({ hours: z.array(operatingHoursSchema) });

export const priceRuleSchema = z
  .object({
    sport: sportSchema,
    weekday: weekdaySchema,
    startTime: timeOfDaySchema,
    endTime: timeOfDaySchema,
    pricePaise: paiseSchema,
  })
  .refine((p) => p.startTime < p.endTime, { message: 'startTime must be before endTime' });

export const setPricesSchema = z.object({ prices: z.array(priceRuleSchema) });

export const createBlockSchema = z
  .object({ startTime: utcDateTimeSchema, endTime: utcDateTimeSchema })
  .refine((b) => b.startTime < b.endTime, { message: 'startTime must be before endTime' });

export type CreateCourtInput = z.infer<typeof createCourtSchema>;
export type PriceRule = z.infer<typeof priceRuleSchema>;
