import { Inject, Injectable } from '@nestjs/common';
import type { CreateFacilityInput, UpdateFacilityInput } from '@rally/shared';
import { desc, eq, sql } from 'drizzle-orm';
import { DB, type Database } from '../../db/db.module.js';
import { facilities } from '../../db/schema/index.js';

const point = (lat: number, lng: number) => sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography` as unknown as string;

// The owner sees their own coordinates (OWN-2). Players never get facility coordinates from here.
const facilityColumns = {
  id: facilities.id,
  name: facilities.name,
  address: facilities.address,
  description: facilities.description,
  location: sql<{ lat: number; lng: number }>`json_build_object('lat', ST_Y(${facilities.location}::geometry), 'lng', ST_X(${facilities.location}::geometry))`,
  verificationStatus: facilities.verificationStatus,
  rejectionReason: facilities.rejectionReason,
  createdAt: facilities.createdAt,
};

// Queries only. Ownership is checked by CourtOwnerGuard before these run.
@Injectable()
export class FacilitiesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async insert(ownerId: string, input: CreateFacilityInput) {
    const [row] = await this.db
      .insert(facilities)
      .values({ ownerId, name: input.name, address: input.address, description: input.description, location: point(input.location.lat, input.location.lng) })
      .returning(facilityColumns);
    return row!;
  }

  // Editing a rejected facility sends it back for review, and the old reason is cleared. This is one statement,
  // so it cannot race with the developer changing the status in the dashboard.
  async update(id: string, input: UpdateFacilityInput) {
    const [row] = await this.db
      .update(facilities)
      .set({
        ...(input.name !== undefined && { name: input.name }),
        ...(input.address !== undefined && { address: input.address }),
        ...(input.description !== undefined && { description: input.description }),
        ...(input.location && { location: point(input.location.lat, input.location.lng) }),
        verificationStatus: sql`case when ${facilities.verificationStatus} = 'rejected' then 'pending'::verification_status else ${facilities.verificationStatus} end`,
        rejectionReason: sql`case when ${facilities.verificationStatus} = 'rejected' then null else ${facilities.rejectionReason} end`,
      })
      .where(eq(facilities.id, id))
      .returning(facilityColumns);
    return row!;
  }

  // Ownership was checked by the guard, so the row exists.
  async findOne(id: string) {
    const [row] = await this.db.select(facilityColumns).from(facilities).where(eq(facilities.id, id));
    return row!;
  }

  listForOwner(ownerId: string, limit: number, offset: number) {
    return this.db
      .select(facilityColumns)
      .from(facilities)
      .where(eq(facilities.ownerId, ownerId))
      .orderBy(desc(facilities.createdAt), desc(facilities.id))
      .limit(limit)
      .offset(offset);
  }
}
