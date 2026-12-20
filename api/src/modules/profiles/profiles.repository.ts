import { Inject, Injectable } from '@nestjs/common';
import type { UpdateMeInput } from '@rally/shared';
import { eq, sql } from 'drizzle-orm';
import { DB, type Database } from '../../db/db.module.js';
import { playerSports, profiles } from '../../db/schema/index.js';

type Role = (typeof profiles.$inferSelect)['role'];
type ProfileFields = Omit<UpdateMeInput, 'role'>;

// Queries only. `home_location` is never selected: no endpoint returns coordinates (NFR-10).
@Injectable()
export class ProfilesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async findRole(id: string): Promise<Role | undefined> {
    const [row] = await this.db.select({ role: profiles.role }).from(profiles).where(eq(profiles.id, id));
    return row?.role;
  }

  // Safe when two first calls arrive together: the second insert does nothing.
  async create(id: string, role: Role, name: string) {
    await this.db.insert(profiles).values({ id, role, name }).onConflictDoNothing();
  }

  async find(id: string) {
    const [profile] = await this.db
      .select({ id: profiles.id, role: profiles.role, name: profiles.name, photoPath: profiles.photoPath })
      .from(profiles)
      .where(eq(profiles.id, id));
    if (!profile) return undefined;
    const sports = await this.db
      .select({ sport: playerSports.sport, skillLevel: playerSports.skillLevel })
      .from(playerSports)
      .where(eq(playerSports.profileId, id))
      .orderBy(playerSports.sport);
    return { ...profile, sports };
  }

  // `sports`, when given, replaces the whole list.
  update(id: string, { name, photoPath, homeLocation, sports }: ProfileFields) {
    return this.db.transaction(async (tx) => {
      const columns = {
        ...(name !== undefined && { name }),
        ...(photoPath !== undefined && { photoPath }),
        ...(homeLocation && {
          homeLocation: sql`ST_SetSRID(ST_MakePoint(${homeLocation.lng}, ${homeLocation.lat}), 4326)::geography` as unknown as string,
        }),
      };
      if (Object.keys(columns).length > 0) await tx.update(profiles).set(columns).where(eq(profiles.id, id));
      if (sports) {
        await tx.delete(playerSports).where(eq(playerSports.profileId, id));
        if (sports.length > 0) await tx.insert(playerSports).values(sports.map((s) => ({ profileId: id, ...s })));
      }
    });
  }
}
