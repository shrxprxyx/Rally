import { RULES, type WalletTransaction } from '@rally/shared';
import { formatRupees } from './format';

// GET /v1/me/wallet. All money is simulated (BKG-5): the wallet holds pretend rupees and the API says so in every answer.
export type WalletEntry = WalletTransaction & { bookingId: string | null };
export type WalletPage = { simulated: true; balancePaise: number; items: WalletEntry[]; limit: number; offset: number };

type EntryType = WalletTransaction['type'];

const CREDITS: ReadonlySet<EntryType> = new Set(['top_up', 'refund', 'share_refund']);
const LABELS: Record<EntryType, string> = {
  top_up: 'Money added',
  payment: 'Booking payment',
  refund: 'Booking refund',
  share_payment: 'Game share paid',
  share_refund: 'Game share refunded',
};

// An amount in the ledger is always positive. The type says whether it came in or went out.
export const isCredit = (type: EntryType) => CREDITS.has(type);
export const entryLabel = (type: EntryType) => LABELS[type];

// "+₹500" for money in, "-₹350" for money out. A plain hyphen-minus, so it reads the same in every font.
export function signedAmount(entry: Pick<WalletTransaction, 'type' | 'amountPaise'>): string {
  return `${isCredit(entry.type) ? '+' : '-'}${formatRupees(entry.amountPaise)}`;
}

// The amounts offered for "add money", in paise. Every one is within what the API accepts.
export const TOP_UP_AMOUNTS = [50_000, 100_000, 200_000, 500_000] as const;
export type TopUpAmount = (typeof TOP_UP_AMOUNTS)[number];
export const topUpOptions = TOP_UP_AMOUNTS.map((paise) => ({ value: String(paise), label: formatRupees(paise) }));

export const MAX_TOP_UP_PAISE = RULES.wallet.maxTopUpPaise;
