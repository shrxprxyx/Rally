import { z } from 'zod';
import {
  latitudeSchema,
  longitudeSchema,
  paginationSchema,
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

// Unknown fields are rejected. Approval mode (OWN-8) can be switched on or off here, but not set when a court is created.
// Switching it never changes bookings that already exist.
export const updateCourtSchema = createCourtSchema
  .extend({ requiresApproval: z.boolean() })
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

// Up to ₹1,00,000 for one slot. Keeps a typo from becoming a price nobody can pay.
const MAX_PRICE_PAISE = 10_000_000;

export const priceRuleSchema = z
  .object({
    sport: sportSchema,
    weekday: weekdaySchema,
    startTime: timeOfDaySchema,
    endTime: timeOfDaySchema,
    pricePaise: paiseSchema.max(MAX_PRICE_PAISE),
  })
  .refine((p) => p.startTime < p.endTime, { message: 'startTime must be before endTime' });

// A time range runs from startTime up to, but not including, endTime. So 06:00-12:00 and 12:00-22:00 do not overlap.
function hasOverlap(rules: { sport: string; weekday: number; startTime: string; endTime: string }[]) {
  const byDay = new Map<string, typeof rules>();
  for (const r of rules) byDay.set(`${r.sport}:${r.weekday}`, [...(byDay.get(`${r.sport}:${r.weekday}`) ?? []), r]);
  return [...byDay.values()].some((day) => {
    const sorted = [...day].sort((a, b) => a.startTime.localeCompare(b.startTime));
    return sorted.some((rule, i) => i > 0 && rule.startTime < sorted[i - 1]!.endTime);
  });
}

// Replaces all of the court's prices. A slot with no price cannot be booked.
export const setPricesSchema = z.object({
  prices: z
    .array(priceRuleSchema)
    .max(500)
    .refine((list) => !hasOverlap(list), { message: 'Price ranges for the same sport and weekday must not overlap' }),
});

// Court photos (OWN-3). The API hands out a signed upload link; the app uploads straight to Storage, then registers the path.
export const IMAGE_EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;
export const imageContentTypeSchema = z.enum(['image/jpeg', 'image/png', 'image/webp']);
export const requestUploadSchema = z.object({ contentType: imageContentTypeSchema });
export const addImageSchema = z.object({
  path: z.string().regex(/^courts\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/, 'Not a path from POST /owner/courts/:id/uploads'),
});

export const createBlockSchema = z
  .object({ startTime: utcDateTimeSchema, endTime: utcDateTimeSchema })
  .refine((b) => b.startTime < b.endTime, { message: 'startTime must be before endTime' });

// "YYYY-MM-DD", a calendar day in Asia/Kolkata.
export const slotsQuerySchema = z.object({ date: z.iso.date() });

// DIS-1, DIS-2. The player's location is needed for the distance order and is never stored or returned.
// `date` and `time` go together: courts that have a free slot starting then. `minRating` is accepted for the
// day reviews exist (Phase 3); until then no court has a rating and the filter keeps every court.
export const listCourtsQuerySchema = z
  .object({
    lat: z.coerce.number().pipe(latitudeSchema),
    lng: z.coerce.number().pipe(longitudeSchema),
    sport: sportSchema.optional(),
    minPricePaise: z.coerce.number().int().nonnegative().optional(),
    maxPricePaise: z.coerce.number().int().nonnegative().optional(),
    date: z.iso.date().optional(),
    time: timeOfDaySchema.optional(),
    minRating: z.coerce.number().min(1).max(5).optional(),
  })
  .extend(paginationSchema.shape)
  .refine((q) => q.minPricePaise === undefined || q.maxPricePaise === undefined || q.minPricePaise <= q.maxPricePaise, {
    message: 'minPricePaise must not be above maxPricePaise',
  })
  .refine((q) => (q.date === undefined) === (q.time === undefined), { message: 'Send date and time together' });

export type CreateCourtInput = z.infer<typeof createCourtSchema>;
export type UpdateCourtInput = z.infer<typeof updateCourtSchema>;
export type SetHoursInput = z.infer<typeof setHoursSchema>;
export type PriceRule = z.infer<typeof priceRuleSchema>;
export type SetPricesInput = z.infer<typeof setPricesSchema>;
export type CreateBlockInput = z.infer<typeof createBlockSchema>;
export type ListCourtsQuery = z.infer<typeof listCourtsQuerySchema>;
export type SlotsQuery = z.infer<typeof slotsQuerySchema>;
export type RequestUploadInput = z.infer<typeof requestUploadSchema>;
export type AddImageInput = z.infer<typeof addImageSchema>;
