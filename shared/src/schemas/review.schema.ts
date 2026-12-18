import { z } from 'zod';

const ratingSchema = z.number().int().min(1).max(5);

export const createReviewSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('court'),
    bookingId: z.uuid(),
    rating: ratingSchema,
    comment: z.string().max(1000).optional(),
  }),
  z.object({
    type: z.literal('player'),
    gameId: z.uuid(),
    playerId: z.uuid(),
    rating: ratingSchema,
  }),
]);

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
