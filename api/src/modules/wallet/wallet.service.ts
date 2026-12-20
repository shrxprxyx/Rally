import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Pagination } from '@rally/shared';
import { WalletRepository } from './wallet.repository.js';

// All payments are simulated (BKG-5): the wallet holds pretend money, and the API says so in every response.
@Injectable()
export class WalletService {
  constructor(private readonly repo: WalletRepository) {}

  async get(profileId: string, { limit, offset }: Pagination) {
    const [balancePaise, items] = await Promise.all([this.repo.balance(profileId), this.repo.history(profileId, limit, offset)]);
    return { simulated: true, balancePaise, items, limit, offset };
  }

  // With an Idempotency-Key header a retry adds the money once. Without one, every call adds money.
  async topUp(profileId: string, amountPaise: number, requestKey: string | undefined) {
    await this.repo.topUp(profileId, amountPaise, `top_up:${profileId}:${requestKey ?? randomUUID()}`);
    return { simulated: true, balancePaise: await this.repo.balance(profileId) };
  }
}
