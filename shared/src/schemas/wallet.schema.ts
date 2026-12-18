import { z } from 'zod';
import { paiseSchema } from './common';

export const walletTransactionTypeSchema = z.enum([
  'payment',
  'refund',
  'share_payment',
  'share_refund',
]);

export const walletTransactionSchema = z.object({
  id: z.uuid(),
  type: walletTransactionTypeSchema,
  amountPaise: paiseSchema,
  createdAt: z.iso.datetime(),
});

export type WalletTransaction = z.infer<typeof walletTransactionSchema>;
