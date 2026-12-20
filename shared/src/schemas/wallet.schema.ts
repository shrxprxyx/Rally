import { z } from 'zod';
import { RULES } from '../constants/rules';
import { paiseSchema } from './common';

export const walletTransactionTypeSchema = z.enum([
  'top_up',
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

// Body of POST /v1/me/wallet/top-up. The payment is simulated: no real money moves.
export const topUpSchema = z.object({
  amountPaise: z.number().int().min(1).max(RULES.wallet.maxTopUpPaise),
});

export type TopUpInput = z.infer<typeof topUpSchema>;
