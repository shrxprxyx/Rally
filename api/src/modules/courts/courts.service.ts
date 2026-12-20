import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { CreateCourtInput, SetHoursInput, SetPricesInput, UpdateCourtInput } from '@rally/shared';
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

  async list(facilityId: string) {
    return { items: await this.repo.listForFacility(facilityId) };
  }
}
