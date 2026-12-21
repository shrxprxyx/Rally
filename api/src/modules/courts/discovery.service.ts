import { Injectable, NotFoundException } from '@nestjs/common';
import type { ListCourtsQuery } from '@rally/shared';
import { localInstant, localParts, weekdayOf } from '../bookings/slot-rules.js';
import { StorageService } from '../storage/storage.service.js';
import { CourtsRepository } from './courts.repository.js';
import { roundedKm } from './distance.js';
import { DiscoveryRepository } from './discovery.repository.js';
import { summarizePrices } from './pricing.service.js';

// DIS-3: what a player sees about a court. Only courts of verified facilities exist for players.
@Injectable()
export class DiscoveryService {
  constructor(
    private readonly repo: CourtsRepository,
    private readonly nearby: DiscoveryRepository,
    private readonly storage: StorageService,
  ) {}

  // DIS-1 and DIS-2. The player's coordinates are used for the order and then forgotten: only a rounded distance goes back.
  // `minRating` is accepted but filters nothing yet, because ratings arrive with reviews in Phase 3 and every court is unrated.
  async list(query: ListCourtsQuery) {
    const slot = query.date && query.time ? this.slotAt(query.date, query.time) : undefined;
    const rows = await this.nearby.listNearby({ ...query, slot });
    const items = rows.map((r) => ({
      id: r.id,
      name: r.name,
      sports: r.sports,
      fromPaise: r.fromPaise,
      distanceKm: roundedKm(r.distanceM),
      rating: null,
      imageUrl: r.imagePath ? this.storage.publicUrl(r.imagePath) : null,
      facility: { id: r.facilityId, name: r.facilityName, address: r.address, location: { lat: r.lat, lng: r.lng } },
    }));
    return { items, limit: query.limit, offset: query.offset };
  }

  private slotAt(date: string, time: string) {
    const start = localInstant(date, time);
    return { start, weekday: weekdayOf(date), minutes: localParts(start).minutes };
  }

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
