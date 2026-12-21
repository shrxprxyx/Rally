import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { loadEnv } from '../config/env.js';
import * as s from './schema/index.js';
import { applyEntry } from '../modules/wallet/ledger.js';

// Sample data for local work. Fixed IDs make it safe to run twice.
// These profiles have no Supabase login. They own the sample courts. Real users sign up and create their own profile.
const OWNER_ID = '00000000-0000-4000-8000-000000000001';
const PLAYER_ID = '00000000-0000-4000-8000-000000000002';
const STARTING_BALANCE_PAISE = 500_000; // simulated payment

// Spread over Bengaluru, plus one in Mysuru and one in Chennai, so distance sorting and filters have something to chew on.
const id = (kind: 'f' | 'c', n: number) => `00000000-0000-4000-8000-${kind}${String(n).padStart(11, '0')}`;

const facilities = [
  { id: '00000000-0000-4000-8000-0000000000f1', name: 'Indiranagar Sports Hub', address: '100 Feet Road, Indiranagar, Bengaluru', lng: 77.6408, lat: 12.9784 },
  { id: '00000000-0000-4000-8000-0000000000f2', name: 'Koramangala Courts', address: '80 Feet Road, Koramangala, Bengaluru', lng: 77.6245, lat: 12.9352 },
  { id: id('f', 3), name: 'HSR Smash Arena', address: 'Sector 2, HSR Layout, Bengaluru', lng: 77.6501, lat: 12.9116 },
  { id: id('f', 4), name: 'Jayanagar Sports Club', address: '4th Block, Jayanagar, Bengaluru', lng: 77.5838, lat: 12.9254 },
  { id: id('f', 5), name: 'Whitefield Play Park', address: 'ITPL Main Road, Whitefield, Bengaluru', lng: 77.7500, lat: 12.9698 },
  { id: id('f', 6), name: 'Hebbal Turf Ground', address: 'Bellary Road, Hebbal, Bengaluru', lng: 77.5970, lat: 13.0358 },
  { id: id('f', 7), name: 'Mysuru Sports Centre', address: 'Vijayanagar, Mysuru', lng: 76.6394, lat: 12.2958 },
  { id: id('f', 8), name: 'Adyar Courts', address: 'Besant Nagar, Chennai', lng: 80.2707, lat: 13.0067 },
];

const courts = [
  { id: '00000000-0000-4000-8000-0000000000c1', facilityId: facilities[0]!.id, name: 'Badminton Court 1', sport: 'badminton' as const, pricePaise: 40_000 },
  { id: '00000000-0000-4000-8000-0000000000c2', facilityId: facilities[1]!.id, name: 'Football Turf', sport: 'football' as const, pricePaise: 120_000 },
  { id: id('c', 3), facilityId: facilities[2]!.id, name: 'Badminton Court A', sport: 'badminton' as const, pricePaise: 35_000 },
  { id: id('c', 4), facilityId: facilities[2]!.id, name: 'Pickleball Court', sport: 'pickleball' as const, pricePaise: 50_000 },
  { id: id('c', 5), facilityId: facilities[3]!.id, name: 'Basketball Court', sport: 'basketball' as const, pricePaise: 80_000 },
  { id: id('c', 6), facilityId: facilities[3]!.id, name: 'Tennis Court 1', sport: 'tennis' as const, pricePaise: 90_000 },
  { id: id('c', 7), facilityId: facilities[4]!.id, name: 'Football Turf', sport: 'football' as const, pricePaise: 150_000 },
  { id: id('c', 8), facilityId: facilities[5]!.id, name: 'Football Turf 5-a-side', sport: 'football' as const, pricePaise: 100_000 },
  { id: id('c', 9), facilityId: facilities[6]!.id, name: 'Badminton Court 1', sport: 'badminton' as const, pricePaise: 25_000 },
  { id: id('c', 10), facilityId: facilities[7]!.id, name: 'Tennis Court', sport: 'tennis' as const, pricePaise: 70_000 },
];

const client = postgres(loadEnv().DATABASE_URL, { max: 1 });
const db = drizzle(client, { schema: s });

await db.transaction(async (tx) => {
  await tx.insert(s.profiles).values([
    { id: OWNER_ID, role: 'court_owner', name: 'Seed Owner' },
    { id: PLAYER_ID, role: 'player', name: 'Seed Player' },
  ]).onConflictDoNothing();

  // Credited through the ledger, so the ledger adds up to the balance. The key makes a second run do nothing.
  await applyEntry(tx, { profileId: PLAYER_ID, type: 'top_up', amountPaise: STARTING_BALANCE_PAISE, idempotencyKey: `seed-top-up:${PLAYER_ID}` });

  for (const f of facilities) {
    await tx.insert(s.facilities).values({
      id: f.id,
      ownerId: OWNER_ID,
      name: f.name,
      address: f.address,
      location: sql`ST_SetSRID(ST_MakePoint(${f.lng}, ${f.lat}), 4326)::geography` as unknown as string,
      verificationStatus: 'verified',
    }).onConflictDoNothing();
  }

  for (const c of courts) {
    await tx.insert(s.courts).values({ id: c.id, facilityId: c.facilityId, name: c.name }).onConflictDoNothing();
    await tx.insert(s.courtSports).values({ courtId: c.id, sport: c.sport }).onConflictDoNothing();
    for (let weekday = 0; weekday <= 6; weekday++) {
      await tx.insert(s.operatingHours).values({ courtId: c.id, weekday, opensAt: '06:00', closesAt: '22:00', slotMinutes: 60 }).onConflictDoNothing();
    }
  }

  // Prices have no natural unique key, so a court only gets its prices if it has none yet.
  for (const c of courts) {
    const [{ count } = { count: 0 }] = await tx.select({ count: sql<number>`count(*)::int` }).from(s.priceRules).where(sql`${s.priceRules.courtId} = ${c.id}`);
    if (count > 0) continue;
    for (let weekday = 0; weekday <= 6; weekday++) {
      await tx.insert(s.priceRules).values({ courtId: c.id, sport: c.sport, weekday, startTime: '06:00', endTime: '22:00', pricePaise: c.pricePaise });
    }
  }
});

await client.end();
console.log('Seeded');
