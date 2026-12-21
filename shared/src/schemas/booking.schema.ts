import { z } from 'zod';
import { RULES } from '../constants/rules';
import { paginationSchema, sportSchema, utcDateTimeSchema } from './common';

export const bookingKindSchema = z.enum(['booking', 'maintenance']);

export const bookingStatusSchema = z.enum([
  'held',
  'pending',
  'confirmed',
  'completed',
  'cancelled',
  'rejected',
  'expired',
]);

export const createBookingSchema = z
  .object({
    courtId: z.uuid(),
    sport: sportSchema,
    startTime: utcDateTimeSchema,
    endTime: utcDateTimeSchema,
  })
  .refine((b) => b.startTime < b.endTime, { message: 'startTime must be before endTime' });

// OWN-7. `date` is a calendar day in Asia/Kolkata and matches the booking's start time.
export const ownerBookingsQuerySchema = z
  .object({
    courtId: z.uuid().optional(),
    status: bookingStatusSchema.optional(),
    date: z.iso.date().optional(),
  })
  .extend(paginationSchema.shape);

// OWN-9. Both dates are Asia/Kolkata calendar days and both are included, so from = to is one day.
export const analyticsQuerySchema = z
  .object({ from: z.iso.date(), to: z.iso.date(), courtId: z.uuid().optional() })
  .refine((q) => q.from <= q.to, { message: 'from must not be after to' })
  .refine((q) => (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 < RULES.analytics.maxRangeDays, {
    message: `Ask for at most ${RULES.analytics.maxRangeDays} days at a time`,
  });

export const joinWaitlistSchema = z.object({
  courtId: z.uuid(),
  startTime: utcDateTimeSchema,
});

export type BookingStatus = z.infer<typeof bookingStatusSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type OwnerBookingsQuery = z.infer<typeof ownerBookingsQuerySchema>;
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
