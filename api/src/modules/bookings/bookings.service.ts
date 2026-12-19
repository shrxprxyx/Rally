import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { CreateBookingInput, Pagination } from '@rally/shared';
import { BookingsRepository } from './bookings.repository.js';
import { checkSlot, localParts } from './slot-rules.js';

// Postgres error code for an exclusion constraint violation (the `no_double_booking` constraint).
const EXCLUSION_VIOLATION = '23P01';

// Drizzle wraps driver errors, so the Postgres code can sit on `cause`.
function pgErrorCode(error: unknown): string | undefined {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.cause?.code ?? e?.code;
}

@Injectable()
export class BookingsService {
  constructor(private readonly repo: BookingsRepository) {}

  async create(profileId: string, input: CreateBookingInput) {
    const startTime = new Date(input.startTime);
    const endTime = new Date(input.endTime);

    const [court, sports, hours] = await Promise.all([
      this.repo.findCourt(input.courtId),
      this.repo.findSports(input.courtId),
      this.repo.findHours(input.courtId, localParts(startTime).weekday),
    ]);
    // Courts of an unverified facility are not visible to players.
    if (!court || court.verificationStatus !== 'verified') throw new NotFoundException('Court not found');
    if (!sports.includes(input.sport)) {
      throw new UnprocessableEntityException({ message: 'This court does not offer that sport', code: 'SPORT_NOT_OFFERED' });
    }
    const problem = checkSlot(startTime, endTime, hours, new Date());
    if (problem) throw new UnprocessableEntityException({ message: 'That slot cannot be booked', code: problem });

    // No availability check first: two requests could both pass it. The database constraint decides (BKG-2).
    try {
      return await this.repo.insert({
        courtId: input.courtId,
        profileId,
        sport: input.sport,
        status: court.requiresApproval ? 'pending' : 'confirmed',
        startTime,
        endTime,
      });
    } catch (error) {
      if (pgErrorCode(error) === EXCLUSION_VIOLATION) {
        throw new ConflictException({ message: 'That slot is already taken', code: 'SLOT_TAKEN' });
      }
      throw error;
    }
  }

  async list(profileId: string, { limit, offset }: Pagination) {
    const items = await this.repo.listForProfile(profileId, limit, offset);
    return { items, limit, offset };
  }

  async get(profileId: string, id: string) {
    const booking = await this.repo.findForProfile(id, profileId);
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }
}
