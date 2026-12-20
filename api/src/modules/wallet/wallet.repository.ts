import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { DB, type Database } from '../../db/db.module.js';
import { walletTransactions, wallets } from '../../db/schema/index.js';
import { applyEntry } from './ledger.js';

@Injectable()
export class WalletRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  // A player with no wallet row yet simply has no money.
  async balance(profileId: string): Promise<number> {
    const [row] = await this.db.select({ balancePaise: wallets.balancePaise }).from(wallets).where(eq(wallets.profileId, profileId));
    return row?.balancePaise ?? 0;
  }

  history(profileId: string, limit: number, offset: number) {
    return this.db
      .select({
        id: walletTransactions.id,
        type: walletTransactions.type,
        amountPaise: walletTransactions.amountPaise,
        bookingId: walletTransactions.bookingId,
        createdAt: walletTransactions.createdAt,
      })
      .from(walletTransactions)
      .innerJoin(wallets, eq(wallets.id, walletTransactions.walletId))
      .where(eq(wallets.profileId, profileId))
      .orderBy(desc(walletTransactions.createdAt), desc(walletTransactions.id))
      .limit(limit)
      .offset(offset);
  }

  topUp(profileId: string, amountPaise: number, idempotencyKey: string) {
    return this.db.transaction((tx) => applyEntry(tx, { profileId, type: 'top_up', amountPaise, idempotencyKey }));
  }
}
