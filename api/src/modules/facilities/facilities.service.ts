import { Injectable } from '@nestjs/common';
import type { CreateFacilityInput, Pagination, UpdateFacilityInput } from '@rally/shared';
import { FacilitiesRepository } from './facilities.repository.js';

// A new facility starts as `pending` and is invisible to players until the developer verifies it (SRS 8.3).
@Injectable()
export class FacilitiesService {
  constructor(private readonly repo: FacilitiesRepository) {}

  create(ownerId: string, input: CreateFacilityInput) {
    return this.repo.insert(ownerId, input);
  }

  get(id: string) {
    return this.repo.findOne(id);
  }

  update(id: string, input: UpdateFacilityInput) {
    return this.repo.update(id, input);
  }

  async list(ownerId: string, { limit, offset }: Pagination) {
    const items = await this.repo.listForOwner(ownerId, limit, offset);
    return { items, limit, offset };
  }
}
