import { z } from 'zod';
import { latitudeSchema, longitudeSchema, skillLevelSchema, sportSchema } from './common';

export const gameStatusSchema = z.enum([
  'scheduled',
  'at_risk',
  'rescue',
  'confirmed',
  'completed',
  'cancelled',
]);

export const participantStatusSchema = z.enum([
  'joined',
  'confirmed',
  'attended',
  'missed',
  'left',
]);

export const createGameSchema = z
  .object({
    bookingId: z.uuid(),
    playerCount: z.number().int().min(2).max(30),
    skillMin: skillLevelSchema,
    skillMax: skillLevelSchema,
  })
  .refine((g) => g.skillMin <= g.skillMax, { message: 'skillMin must not exceed skillMax' });

export const findGamesQuerySchema = z.object({
  lat: latitudeSchema,
  lng: longitudeSchema,
  sport: sportSchema.optional(),
  skill: skillLevelSchema.optional(),
});

export const inviteToGameSchema = z.object({ playerId: z.uuid() });

export const checkInSchema = z.object({
  qrToken: z.string().min(1),
  lat: latitudeSchema,
  lng: longitudeSchema,
});

export const resolveGameSchema = z.object({ action: z.enum(['play_short', 'cancel']) });

export type GameStatus = z.infer<typeof gameStatusSchema>;
export type ParticipantStatus = z.infer<typeof participantStatusSchema>;
export type CreateGameInput = z.infer<typeof createGameSchema>;
