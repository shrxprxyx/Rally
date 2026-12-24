import { z } from 'zod';
import {
  latitudeSchema,
  longitudeSchema,
  skillLevelSchema,
  sportSchema,
  timeOfDaySchema,
  weekdaySchema,
} from './common';

export const roleSchema = z.enum(['player', 'court_owner']);

// A person's display name. The messages are written to be shown as they are, under the field.
export const nameSchema = z.string().trim().min(1, 'Enter your name').max(80, 'Use at most 80 characters');

export const playerSportSchema = z.object({
  sport: sportSchema,
  skillLevel: skillLevelSchema,
});

export const availabilitySlotSchema = z
  .object({
    weekday: weekdaySchema,
    startTime: timeOfDaySchema,
    endTime: timeOfDaySchema,
  })
  .refine((s) => s.startTime < s.endTime, { message: 'startTime must be before endTime' });

export const updateProfileSchema = z.object({
  name: nameSchema.optional(),
  photoPath: z.string().max(255).optional(),
  homeLocation: z.object({ lat: latitudeSchema, lng: longitudeSchema }).optional(),
  sports: z
    .array(playerSportSchema)
    .refine((list) => new Set(list.map((s) => s.sport)).size === list.length, { message: 'List each sport once' })
    .optional(),
  availability: z.array(availabilitySlotSchema).optional(),
});

// What GET /v1/me and PATCH /v1/me return. The home location is never part of it (NFR-10).
export const profileSchema = z.object({
  id: z.uuid(),
  role: roleSchema,
  name: z.string(),
  photoPath: z.string().nullable(),
  // The public link to the photo, so the app does not need to know where photos are stored.
  photoUrl: z.string().nullable(),
  sports: z.array(playerSportSchema),
});

// Body of PATCH /v1/me. The first call creates the profile and must carry `role` and `name` (ACC-2).
// The role can never change after that. Availability arrives with the game-finding phase, so it is not accepted yet.
export const updateMeSchema = updateProfileSchema
  .omit({ availability: true })
  .extend({ role: roleSchema.optional() })
  .strict();

export type Role = z.infer<typeof roleSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type Profile = z.infer<typeof profileSchema>;
