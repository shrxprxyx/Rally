import { z } from 'zod';
import { sportSchema, utcDateTimeSchema } from './common';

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

export const joinWaitlistSchema = z.object({
  courtId: z.uuid(),
  startTime: utcDateTimeSchema,
});

export type BookingStatus = z.infer<typeof bookingStatusSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
