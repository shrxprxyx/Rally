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

const facilities = [
  { id: '00000000-0000-4000-8000-0000000000f1', name: 'Indiranagar Sports Hub', address: '100 Feet Road, Indiranagar, Bengaluru', lng: 77.6408, lat: 12.9784 },
  { id: '00000000-0000-4000-8000-0000000000f2', name: 'Koramangala Courts', address: '80 Feet Road, Koramangala, Bengaluru', lng: 77.6245, lat: 12.9352 },
];

const courts = [
  { id: '00000000-0000-4000-8000-0000000000c1', facilityId: facilities[0]!.id, name: 'Badminton Court 1', sport: 'badminton' as const, pricePaise: 40_000 },
  { id: '00000000-0000-4000-8000-0000000000c2', facilityId: facilities[1]!.id, name: 'Football Turf', sport: 'football' as const, pricePaise: 120_000 },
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

  // Prices have no natural unique key, so only add them to a fresh database.
  const [{ count } = { count: 0 }] = await tx.select({ count: sql<number>`count(*)::int` }).from(s.priceRules);
  if (count === 0) {
    for (const c of courts) {
      for (let weekday = 0; weekday <= 6; weekday++) {
        await tx.insert(s.priceRules).values({ courtId: c.id, sport: c.sport, weekday, startTime: '06:00', endTime: '22:00', pricePaise: c.pricePaise });
      }
    }
  }
});

await client.end();
console.log('Seeded');
