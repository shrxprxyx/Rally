import { Injectable } from '@nestjs/common';
import type { CreateCourtInput, SetHoursInput, UpdateCourtInput } from '@rally/shared';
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

  async list(facilityId: string) {
    return { items: await this.repo.listForFacility(facilityId) };
  }
}
