import { z } from 'zod';
import { latitudeSchema, longitudeSchema } from './common';

export const verificationStatusSchema = z.enum(['pending', 'verified', 'rejected']);

export const createFacilitySchema = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().min(1).max(300),
  description: z.string().max(2000).optional(),
  location: z.object({ lat: latitudeSchema, lng: longitudeSchema }),
});

export const updateFacilitySchema = createFacilitySchema.partial();

export type VerificationStatus = z.infer<typeof verificationStatusSchema>;
export type CreateFacilityInput = z.infer<typeof createFacilitySchema>;
