import { z } from 'zod';
import { latitudeSchema, longitudeSchema } from './common';

export const verificationStatusSchema = z.enum(['pending', 'verified', 'rejected']);

export const createFacilitySchema = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().min(1).max(300),
  description: z.string().max(2000).optional(),
  location: z.object({ lat: latitudeSchema, lng: longitudeSchema }),
});

// Unknown fields are rejected, so a client cannot send `verificationStatus` and hope it is applied.
export const updateFacilitySchema = createFacilitySchema
  .partial()
  .strict()
  .refine((f) => Object.keys(f).length > 0, { message: 'Send at least one field to change' });

export type VerificationStatus = z.infer<typeof verificationStatusSchema>;
export type CreateFacilityInput = z.infer<typeof createFacilitySchema>;
export type UpdateFacilityInput = z.infer<typeof updateFacilitySchema>;
