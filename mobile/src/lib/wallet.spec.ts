import { describe, expect, it } from 'vitest';
import { topUpSchema } from '@rally/shared';
import { TOP_UP_AMOUNTS, entryLabel, isCredit, signedAmount, topUpOptions } from './wallet';

describe('wallet entries', () => {
  it('counts a top-up and the two refunds as money in, and payments as money out', () => {
    expect(['top_up', 'refund', 'share_refund'].every((t) => isCredit(t as never))).toBe(true);
    expect(['payment', 'share_payment'].some((t) => isCredit(t as never))).toBe(false);
  });

  it('shows the sign and the rupees', () => {
    expect(signedAmount({ type: 'top_up', amountPaise: 100_000 })).toBe('+₹1,000');
    expect(signedAmount({ type: 'payment', amountPaise: 35_000 })).toBe('-₹350');
    expect(signedAmount({ type: 'refund', amountPaise: 17_550 })).toBe('+₹175.50');
  });

  it('has a plain name for every kind of entry', () => {
    expect(entryLabel('top_up')).toBe('Money added');
    expect(entryLabel('payment')).toBe('Booking payment');
    expect(entryLabel('refund')).toBe('Booking refund');
  });
});

describe('top-up amounts', () => {
  it('are all accepted by the API, shown in rupees', () => {
    for (const amountPaise of TOP_UP_AMOUNTS) expect(topUpSchema.safeParse({ amountPaise }).success, String(amountPaise)).toBe(true);
    expect(topUpOptions.map((o) => o.label)).toEqual(['₹500', '₹1,000', '₹2,000', '₹5,000']);
  });
});
