import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { CreateBlockInput, CreateCourtInput, Pagination, SetHoursInput, SetPricesInput, UpdateCourtInput } from '@rally/shared';
import { EXCLUSION_VIOLATION, pgErrorCode } from '../../db/pg-errors.js';
import { CourtsRepository } from './courts.repository.js';

// Owners can set up courts while the facility is still `pending`. Players only see them once it is verified (SRS 8.3).
// Changing hours or sports never touches bookings that already exist, so no player is cancelled by an edit.
@Injectable()
export class CourtsService {
  constructor(private readonly repo: CourtsRepository) {}

  async create(facilityId: string, input: CreateCourtInput) {
    return this.repo.findOne(await this.repo.insert(facilityId, input));
  }

  async update(id: string, input: UpdateCourtInput) {
    await this.repo.update(id, input);
    return this.repo.findOne(id);
  }

  async setHours(id: string, { hours }: SetHoursInput) {
    await this.repo.setHours(id, hours);
    return this.repo.findOne(id);
  }

  // Replaces all of the court's prices. A price for a sport the court does not offer is refused, so a typo
  // cannot leave a price that nothing can use. A slot with no price cannot be booked.
  async setPrices(id: string, { prices }: SetPricesInput) {
    const court = (await this.repo.findOne(id))!;
    const unknown = prices.find((p) => !court.sports.includes(p.sport));
    if (unknown) {
      throw new UnprocessableEntityException({ message: `This court does not offer ${unknown.sport}`, code: 'SPORT_NOT_OFFERED' });
    }
    await this.repo.setPrices(id, prices);
    return this.repo.findOne(id);
  }

  // Blocks time for maintenance (OWN-6). It never cancels anyone: if a booking, a request waiting for approval
  // or another block is already in that time, the whole request fails with 409 and the owner decides what to do.
  async createBlock(courtId: string, ownerId: string, input: CreateBlockInput) {
    const startTime = new Date(input.startTime);
    const endTime = new Date(input.endTime);
    if (endTime <= new Date()) {
      throw new UnprocessableEntityException({ message: 'That time is already over', code: 'BLOCK_IN_PAST' });
    }
    try {
      return await this.repo.insertBlock(courtId, ownerId, startTime, endTime);
    } catch (error) {
      if (pgErrorCode(error) === EXCLUSION_VIOLATION) {
        throw new ConflictException({ message: 'That time overlaps a booking or another block', code: 'TIME_TAKEN' });
      }
      throw error;
    }
  }

  async listBlocks(courtId: string, { limit, offset }: Pagination) {
    const items = await this.repo.listBlocks(courtId, new Date(), limit, offset);
    return { items, limit, offset };
  }

  // Takes the block away, which frees the time for players again.
  async deleteBlock(courtId: string, blockId: string) {
    if (!(await this.repo.deleteBlock(courtId, blockId))) throw new NotFoundException('Block not found');
  }

  async list(facilityId: string) {
    return { items: await this.repo.listForFacility(facilityId) };
  }
}
