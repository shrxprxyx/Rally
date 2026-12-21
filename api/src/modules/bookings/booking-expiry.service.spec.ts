import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookingsRepository } from './bookings.repository.js';
import { BookingExpiryService } from './booking-expiry.service.js';

// The database behaviour is covered end to end in test/tick.e2e-spec.ts. This is the part a database cannot show easily:
// one booking that fails must not stop the others.
const fakeTx = { update: () => ({ set: () => ({ where: async () => undefined }) }) };

function service(lock: (id: string) => unknown, ids = ['a', 'b', 'c']) {
  const repo = {
    findPendingBefore: vi.fn(async () => ids),
    transaction: async (run: (tx: unknown) => unknown) => run(fakeTx),
    lock: async (_tx: unknown, id: string) => lock(id),
  };
  return { service: new BookingExpiryService(repo as unknown as BookingsRepository), repo };
}

const pending = (id: string) => ({ id, profileId: 'p', amountPaise: 0, status: 'pending' });

describe('BookingExpiryService.expirePending', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('keeps going after one booking fails, and counts it', async () => {
    const { service: s } = service((id) => {
      if (id === 'b') throw new Error('boom');
      return pending(id);
    });
    expect(await s.expirePending()).toEqual({ expired: 2, failed: 1 });
  });

  it('skips a booking that is no longer waiting, or is gone', async () => {
    const { service: s } = service((id) => (id === 'a' ? { ...pending(id), status: 'confirmed' } : id === 'b' ? undefined : pending(id)));
    expect(await s.expirePending()).toEqual({ expired: 1, failed: 0 });
  });

  it('looks for requests older than the approval window', async () => {
    const { service: s, repo } = service(pending, []);
    const now = new Date('2030-01-01T12:00:00Z');
    await s.expirePending(now);
    // 30 minutes (RULES.booking.approvalExpiryMinutes) before now.
    expect(repo.findPendingBefore).toHaveBeenCalledWith(new Date('2030-01-01T11:30:00Z'), expect.any(Number));
  });
});
