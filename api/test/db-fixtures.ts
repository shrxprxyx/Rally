import { randomUUID } from 'node:crypto';
import postgres from 'postgres';

// Creates an isolated owner, facility, court and player, so tests never touch seed data.
export async function createFixtures(sql: postgres.Sql) {
  const ownerId = randomUUID();
  const playerId = randomUUID();
  const facilityId = randomUUID();
  const courtId = randomUUID();
  await sql`INSERT INTO profiles (id, role, name) VALUES (${ownerId}, 'court_owner', 'Test Owner'), (${playerId}, 'player', 'Test Player')`;
  await sql`INSERT INTO facilities (id, owner_id, name, address, location) VALUES (${facilityId}, ${ownerId}, 'Test', 'Test', ST_SetSRID(ST_MakePoint(77.6, 12.9), 4326)::geography)`;
  await sql`INSERT INTO courts (id, facility_id, name) VALUES (${courtId}, ${facilityId}, 'Test Court')`;
  return {
    ownerId,
    playerId,
    courtId,
    async cleanup() {
      await sql`DELETE FROM bookings WHERE court_id = ${courtId}`;
      await sql`DELETE FROM courts WHERE id = ${courtId}`;
      await sql`DELETE FROM facilities WHERE id = ${facilityId}`;
      await sql`DELETE FROM profiles WHERE id IN (${ownerId}, ${playerId})`;
    },
  };
}
