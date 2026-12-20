import { z } from 'zod';
import {
  paiseSchema,
  sportSchema,
  timeOfDaySchema,
  utcDateTimeSchema,
  weekdaySchema,
} from './common';

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const createCourtSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(2000).optional(),
  sports: z
    .array(sportSchema)
    .min(1)
    .refine((list) => new Set(list).size === list.length, { message: 'List each sport once' }),
});

// Unknown fields are rejected. Approval is switched on in its own part, not here.
export const updateCourtSchema = createCourtSchema
  .partial()
  .strict()
  .refine((c) => Object.keys(c).length > 0, { message: 'Send at least one field to change' });

export const operatingHoursSchema = z
  .object({
    weekday: weekdaySchema,
    opensAt: timeOfDaySchema,
    closesAt: timeOfDaySchema,
    slotMinutes: z.number().int().min(15).max(240),
  })
  .refine((h) => h.opensAt < h.closesAt, { message: 'opensAt must be before closesAt' })
  .refine((h) => h.opensAt >= h.closesAt || toMinutes(h.closesAt) - toMinutes(h.opensAt) >= h.slotMinutes, {
    message: 'The opening hours must fit at least one slot',
  });

// Replaces the whole week. A weekday that is left out means the court is closed that day.
export const setHoursSchema = z.object({
  hours: z
    .array(operatingHoursSchema)
    .refine((list) => new Set(list.map((h) => h.weekday)).size === list.length, { message: 'List each weekday once' }),
});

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
export type UpdateCourtInput = z.infer<typeof updateCourtSchema>;
export type SetHoursInput = z.infer<typeof setHoursSchema>;
export type PriceRule = z.infer<typeof priceRuleSchema>;
