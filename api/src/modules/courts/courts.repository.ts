import { Inject, Injectable } from '@nestjs/common';
import type { CreateCourtInput, SetHoursInput, SetPricesInput, UpdateCourtInput } from '@rally/shared';
import { and, asc, count, eq, gt, inArray, max, sql } from 'drizzle-orm';
import { lockCourt } from '../../db/court-lock.js';
import { DB, type Database } from '../../db/db.module.js';
import { bookings, courtImages, courts, courtSports, facilities, operatingHours, priceRules } from '../../db/schema/index.js';

type Sport = (typeof courtSports.$inferSelect)['sport'];
type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

const courtColumns = {
  id: courts.id,
  facilityId: courts.facilityId,
  name: courts.name,
  description: courts.description,
  requiresApproval: courts.requiresApproval,
  createdAt: courts.createdAt,
};

// Postgres returns `time` as "HH:MM:SS". The API speaks "HH:MM", like the shared schemas.
const clock = (time: string) => time.slice(0, 5);

// Queries only. Ownership is checked by CourtOwnerGuard before these run.
@Injectable()
export class CourtsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  insert(facilityId: string, input: CreateCourtInput) {
    return this.db.transaction(async (tx) => {
      const [court] = await tx.insert(courts).values({ facilityId, name: input.name, description: input.description }).returning({ id: courts.id });
      await this.replaceSports(tx, court!.id, input.sports);
      return court!.id;
    });
  }

  update(id: string, input: UpdateCourtInput) {
    return this.db.transaction(async (tx) => {
      if (input.name !== undefined || input.description !== undefined || input.requiresApproval !== undefined) {
        await tx
          .update(courts)
          .set({
            ...(input.name !== undefined && { name: input.name }),
            ...(input.description !== undefined && { description: input.description }),
            ...(input.requiresApproval !== undefined && { requiresApproval: input.requiresApproval }),
          })
          .where(eq(courts.id, id));
      }
      if (input.sports) await this.replaceSports(tx, id, input.sports);
    });
  }

  // The whole week at once: the old rows go and the new ones come in, or nothing changes.
  setHours(courtId: string, hours: SetHoursInput['hours']) {
    return this.db.transaction(async (tx) => {
      await tx.delete(operatingHours).where(eq(operatingHours.courtId, courtId));
      if (hours.length > 0) await tx.insert(operatingHours).values(hours.map((h) => ({ courtId, ...h })));
    });
  }

  // All of the court's prices at once, like the hours: the old rules go and the new ones come in, or nothing changes.
  setPrices(courtId: string, prices: SetPricesInput['prices']) {
    return this.db.transaction(async (tx) => {
      await tx.delete(priceRules).where(eq(priceRules.courtId, courtId));
      if (prices.length > 0) await tx.insert(priceRules).values(prices.map((p) => ({ courtId, ...p })));
    });
  }

  // A maintenance block is a row in `bookings`, so the same `no_double_booking` constraint stops it overlapping
  // a booking or another block. It is a plain insert: a clash fails with 23P01 and nothing else changes.
  async insertBlock(courtId: string, ownerId: string, startTime: Date, endTime: Date) {
    return this.db.transaction(async (tx) => {
      await lockCourt(tx, courtId);
      const [row] = await tx
        .insert(bookings)
        .values({ courtId, profileId: ownerId, kind: 'maintenance', status: 'confirmed', startTime, endTime })
        .returning({ id: bookings.id, courtId: bookings.courtId, startTime: bookings.startTime, endTime: bookings.endTime });
      return row!;
    });
  }

  // Blocks that have not ended yet, soonest first. Past blocks no longer matter to anyone.
  listBlocks(courtId: string, now: Date, limit: number, offset: number) {
    return this.db
      .select({ id: bookings.id, courtId: bookings.courtId, startTime: bookings.startTime, endTime: bookings.endTime })
      .from(bookings)
      .where(and(eq(bookings.courtId, courtId), eq(bookings.kind, 'maintenance'), gt(bookings.endTime, now)))
      .orderBy(asc(bookings.startTime), asc(bookings.id))
      .limit(limit)
      .offset(offset);
  }

  // Only a maintenance block of this court can be deleted, never a player's booking. Returns false if there was none.
  async deleteBlock(courtId: string, blockId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(bookings)
      .where(and(eq(bookings.id, blockId), eq(bookings.courtId, courtId), eq(bookings.kind, 'maintenance')))
      .returning({ id: bookings.id });
    return deleted.length > 0;
  }

  async countImages(courtId: string): Promise<number> {
    const [row] = await this.db.select({ n: count() }).from(courtImages).where(eq(courtImages.courtId, courtId));
    return row!.n;
  }

  // Adds the photo after the last one. Locking the court row makes two adds at once line up, so they cannot take
  // the same position. Adding a path that is already there changes nothing and returns the existing photo.
  addImage(courtId: string, path: string, maxImages: number) {
    return this.db.transaction(async (tx) => {
      await tx.select({ id: courts.id }).from(courts).where(eq(courts.id, courtId)).for('update');
      const [existing] = await tx.select().from(courtImages).where(and(eq(courtImages.courtId, courtId), eq(courtImages.path, path)));
      if (existing) return { image: existing };

      const [stats] = await tx.select({ n: count(), last: max(courtImages.position) }).from(courtImages).where(eq(courtImages.courtId, courtId));
      if (stats!.n >= maxImages) return { full: true as const };
      const [image] = await tx.insert(courtImages).values({ courtId, path, position: (stats!.last ?? -1) + 1 }).returning();
      return { image: image! };
    });
  }

  // Returns the file path so the caller can remove the file too, or undefined if the court has no such photo.
  async deleteImage(courtId: string, imageId: string): Promise<string | undefined> {
    const [row] = await this.db
      .delete(courtImages)
      .where(and(eq(courtImages.id, imageId), eq(courtImages.courtId, courtId)))
      .returning({ path: courtImages.path });
    return row?.path;
  }

  async findOne(id: string) {
    return (await this.withDetails(await this.db.select(courtColumns).from(courts).where(eq(courts.id, id))))[0];
  }

  // What a player may see: the court and its facility, only once the facility is verified (SRS 8.3).
  async findVisible(id: string) {
    const rows = await this.db
      .select({
        ...courtColumns,
        facility: {
          id: facilities.id,
          name: facilities.name,
          address: facilities.address,
          description: facilities.description,
          location: sql<{ lat: number; lng: number }>`json_build_object('lat', ST_Y(${facilities.location}::geometry), 'lng', ST_X(${facilities.location}::geometry))`,
        },
      })
      .from(courts)
      .innerJoin(facilities, eq(facilities.id, courts.facilityId))
      .where(and(eq(courts.id, id), eq(facilities.verificationStatus, 'verified')));
    return (await this.withDetails(rows))[0];
  }

  async listForFacility(facilityId: string, limit: number, offset: number) {
    return this.withDetails(
      await this.db.select(courtColumns).from(courts).where(eq(courts.facilityId, facilityId)).orderBy(asc(courts.createdAt), asc(courts.id)).limit(limit).offset(offset),
    );
  }

  private async replaceSports(tx: Tx, courtId: string, sports: Sport[]) {
    await tx.delete(courtSports).where(eq(courtSports.courtId, courtId));
    await tx.insert(courtSports).values(sports.map((sport) => ({ courtId, sport })));
  }

  // Adds each court's sports, weekly hours, prices and photos, using four queries however many courts there are.
  private async withDetails<R extends { id: string }>(rows: R[]) {
    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return [];
    const [sports, hours, prices, images] = await Promise.all([
      this.db.select().from(courtSports).where(inArray(courtSports.courtId, ids)).orderBy(asc(courtSports.sport)),
      this.db.select().from(operatingHours).where(inArray(operatingHours.courtId, ids)).orderBy(asc(operatingHours.weekday)),
      this.db.select().from(priceRules).where(inArray(priceRules.courtId, ids)).orderBy(asc(priceRules.sport), asc(priceRules.weekday), asc(priceRules.startTime)),
      this.db.select().from(courtImages).where(inArray(courtImages.courtId, ids)).orderBy(asc(courtImages.position)),
    ]);
    return rows.map((court) => ({
      ...court,
      sports: sports.filter((s) => s.courtId === court.id).map((s) => s.sport),
      hours: hours
        .filter((h) => h.courtId === court.id)
        .map((h) => ({ weekday: h.weekday, opensAt: clock(h.opensAt), closesAt: clock(h.closesAt), slotMinutes: h.slotMinutes })),
      prices: prices
        .filter((p) => p.courtId === court.id)
        .map((p) => ({ sport: p.sport, weekday: p.weekday, startTime: clock(p.startTime), endTime: clock(p.endTime), pricePaise: p.pricePaise })),
      images: images.filter((i) => i.courtId === court.id).map((i) => ({ id: i.id, path: i.path, position: i.position })),
    }));
  }
}
