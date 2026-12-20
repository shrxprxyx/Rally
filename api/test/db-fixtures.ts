import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { createAuthUser } from './auth-fixtures.js';

// Creates an isolated owner, verified facility, bookable court and player, so tests never touch seed data.
// The player is a real Supabase user, and `playerToken` is their access token. The owner is only a profile row.
// The court offers badminton in 60-minute slots, 06:00 to 22:00 (Asia/Kolkata) every day.
export async function createFixtures(sql: postgres.Sql) {
  const ownerId = randomUUID();
  const player = await createAuthUser();
  const playerId = player.id;
  const facilityId = randomUUID();
  const courtId = randomUUID();
  await sql`INSERT INTO profiles (id, role, name) VALUES (${ownerId}, 'court_owner', 'Test Owner'), (${playerId}, 'player', 'Test Player')`;
  await sql`INSERT INTO facilities (id, owner_id, name, address, location, verification_status) VALUES (${facilityId}, ${ownerId}, 'Test', 'Test', ST_SetSRID(ST_MakePoint(77.6, 12.9), 4326)::geography, 'verified')`;
  await sql`INSERT INTO courts (id, facility_id, name) VALUES (${courtId}, ${facilityId}, 'Test Court')`;
  await sql`INSERT INTO court_sports (court_id, sport) VALUES (${courtId}, 'badminton')`;
  await sql`INSERT INTO operating_hours (court_id, weekday, opens_at, closes_at, slot_minutes)
             SELECT ${courtId}::uuid, d, '06:00', '22:00', 60 FROM generate_series(0, 6) AS d`;
  return {
    ownerId,
    playerId,
    playerToken: player.token,
    courtId,
    async cleanup() {
      await sql`DELETE FROM bookings WHERE court_id = ${courtId}`;
      await sql`DELETE FROM idempotency_keys WHERE profile_id IN (${ownerId}, ${playerId})`;
      await sql`DELETE FROM operating_hours WHERE court_id = ${courtId}`;
      await sql`DELETE FROM court_sports WHERE court_id = ${courtId}`;
      await sql`DELETE FROM courts WHERE id = ${courtId}`;
      await sql`DELETE FROM facilities WHERE id = ${facilityId}`;
      await sql`DELETE FROM profiles WHERE id IN (${ownerId}, ${playerId})`;
      await player.remove();
    },
  };
}
