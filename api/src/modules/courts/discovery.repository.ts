import { Inject, Injectable } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';
import { DB, type Database } from '../../db/db.module.js';

export type CourtFilters = {
  lat: number;
  lng: number;
  sport?: string;
  minPricePaise?: number;
  maxPricePaise?: number;
  // A slot that starts at `start` (local weekday and minutes since local midnight) must exist and be free.
  slot?: { start: Date; weekday: number; minutes: number };
  limit: number;
  offset: number;
};

export type CourtRow = {
  id: string;
  name: string;
  facilityId: string;
  facilityName: string;
  address: string;
  lat: number;
  lng: number;
  distanceM: number;
  sports: string[];
  fromPaise: number | null;
  imagePath: string | null;
};

const minutes = (column: SQL) => sql`(extract(epoch from ${column}) / 60)::int`;

// Queries only. Courts of unverified facilities never appear (SRS 8.3).
@Injectable()
export class DiscoveryRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  // Nearest first. `<->` on geography is the operator the GiST index on facilities.location can order by.
  // The court id breaks ties, so the order is total and pages never repeat or skip a court.
  async listNearby(f: CourtFilters): Promise<CourtRow[]> {
    const origin = sql`ST_SetSRID(ST_MakePoint(${f.lng}, ${f.lat}), 4326)::geography`;
    const sportPrice = f.sport ? sql`and pr.sport = ${f.sport}` : sql``;

    const where: SQL[] = [sql`f.verification_status = 'verified'`];
    if (f.sport) where.push(sql`exists (select 1 from court_sports cs where cs.court_id = c.id and cs.sport = ${f.sport})`);
    if (f.minPricePaise !== undefined || f.maxPricePaise !== undefined) {
      where.push(sql`exists (
        select 1 from price_rules pr
         where pr.court_id = c.id ${sportPrice}
           ${f.minPricePaise !== undefined ? sql`and pr.price_paise >= ${f.minPricePaise}` : sql``}
           ${f.maxPricePaise !== undefined ? sql`and pr.price_paise <= ${f.maxPricePaise}` : sql``})`);
    }
    if (f.slot) {
      const { start, weekday, minutes: m } = f.slot;
      where.push(sql`${start.toISOString()}::timestamptz > now()`);
      // The court is open then, the time is the start of one of its slots, and nothing active overlaps that slot.
      where.push(sql`exists (
        select 1 from operating_hours oh
         where oh.court_id = c.id and oh.weekday = ${weekday}
           and ${minutes(sql`oh.opens_at`)} <= ${m}
           and ${m} + oh.slot_minutes <= ${minutes(sql`oh.closes_at`)}
           and (${m} - ${minutes(sql`oh.opens_at`)}) % oh.slot_minutes = 0
           and not exists (
             select 1 from bookings b
              where b.court_id = c.id and b.status in ('held', 'pending', 'confirmed')
                and b.start_time < ${start.toISOString()}::timestamptz + oh.slot_minutes * interval '1 minute'
                and b.end_time > ${start.toISOString()}::timestamptz))`);
    }

    const rows = await this.db.execute<{
      id: string; name: string; facility_id: string; facility_name: string; address: string; lat: number; lng: number;
      distance_m: number; sports: string[]; from_paise: number | null; image_path: string | null;
    }>(sql`
      select c.id, c.name, f.id as facility_id, f.name as facility_name, f.address,
             ST_Y(f.location::geometry) as lat, ST_X(f.location::geometry) as lng,
             (f.location <-> ${origin}) as distance_m,
             array(select cs.sport::text from court_sports cs where cs.court_id = c.id order by cs.sport) as sports,
             (select min(pr.price_paise)::int from price_rules pr where pr.court_id = c.id ${sportPrice}) as from_paise,
             (select ci.path from court_images ci where ci.court_id = c.id order by ci.position limit 1) as image_path
        from courts c
        join facilities f on f.id = c.facility_id
       where ${sql.join(where, sql` and `)}
       order by f.location <-> ${origin}, c.id
       limit ${f.limit} offset ${f.offset}`);

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      facilityId: r.facility_id,
      facilityName: r.facility_name,
      address: r.address,
      lat: Number(r.lat),
      lng: Number(r.lng),
      distanceM: Number(r.distance_m),
      sports: r.sports,
      fromPaise: r.from_paise,
      imagePath: r.image_path,
    }));
  }
}
