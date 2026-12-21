import { Injectable, NotFoundException } from '@nestjs/common';
import { StorageService } from '../storage/storage.service.js';
import { CourtsRepository } from './courts.repository.js';
import { summarizePrices } from './pricing.service.js';

// DIS-3: what a player sees about a court. Only courts of verified facilities exist for players.
@Injectable()
export class DiscoveryService {
  constructor(
    private readonly repo: CourtsRepository,
    private readonly storage: StorageService,
  ) {}

  async detail(id: string) {
    const court = await this.repo.findVisible(id);
    if (!court) throw new NotFoundException('Court not found');
    return {
      id: court.id,
      name: court.name,
      description: court.description,
      requiresApproval: court.requiresApproval,
      sports: court.sports,
      facility: court.facility,
      hours: court.hours,
      images: court.images.map((image) => ({ id: image.id, position: image.position, url: this.storage.publicUrl(image.path) })),
      priceSummary: summarizePrices(court.prices),
    };
  }
}
