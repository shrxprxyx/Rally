import { z } from 'zod';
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

export const joinWaitlistSchema = z.object({
  courtId: z.uuid(),
  startTime: utcDateTimeSchema,
});

export type BookingStatus = z.infer<typeof bookingStatusSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type OwnerBookingsQuery = z.infer<typeof ownerBookingsQuerySchema>;
