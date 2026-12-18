import { z } from 'zod';

export const rescueInviteStatusSchema = z.enum(['sent', 'accepted', 'declined', 'expired']);

export type RescueInviteStatus = z.infer<typeof rescueInviteStatusSchema>;
