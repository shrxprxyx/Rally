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
  name: z.string().trim().min(1).max(80).optional(),
  photoPath: z.string().optional(),
  homeLocation: z.object({ lat: latitudeSchema, lng: longitudeSchema }).optional(),
  sports: z.array(playerSportSchema).optional(),
  availability: z.array(availabilitySlotSchema).optional(),
});

export type Role = z.infer<typeof roleSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
