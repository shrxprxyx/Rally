import { Injectable } from '@nestjs/common';
import type { OwnerBookingsQuery } from '@rally/shared';
import { OwnerBookingsRepository } from './owner-bookings.repository.js';
import { localMidnight } from './slot-rules.js';

const DAY_MS = 86_400_000;

// OWN-7: the bookings of the owner's own courts. Players are shown by name only.
@Injectable()
export class OwnerBookingsService {
  constructor(private readonly repo: OwnerBookingsRepository) {}

  async list(ownerId: string, { courtId, status, date, limit, offset }: OwnerBookingsQuery) {
    // A day is 24 hours in Asia/Kolkata, which has no daylight saving.
    const from = date ? new Date(localMidnight(date)) : undefined;
    const to = from && new Date(from.getTime() + DAY_MS);
    const rows = await this.repo.list({ ownerId, courtId, status, from, to, limit, offset });
    const items = rows.map(({ playerName, ...booking }) => ({ ...booking, player: { name: playerName } }));
    return { items, limit, offset };
  }
}
