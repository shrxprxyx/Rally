import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { createAuthUser } from './auth-fixtures.js';

// Creates an isolated owner, verified facility, bookable court and player, so tests never touch seed data.
// The player is a real Supabase user, and `playerToken` is their access token. The owner is only a profile row.
// The court offers badminton in 60-minute slots, 06:00 to 22:00 (Asia/Kolkata) every day, at PRICE_PAISE a slot.
// The player's wallet starts with STARTING_BALANCE_PAISE of simulated money.
export const PRICE_PAISE = 40_000;
export const STARTING_BALANCE_PAISE = 100_000_000;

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
  await sql`INSERT INTO price_rules (court_id, sport, weekday, start_time, end_time, price_paise)
             SELECT ${courtId}::uuid, 'badminton', d, '06:00', '22:00', ${PRICE_PAISE} FROM generate_series(0, 6) AS d`;
  // The starting balance is a real top-up in the ledger, so the ledger always adds up to the balance.
  const [wallet] = await sql`INSERT INTO wallets (profile_id, balance_paise) VALUES (${playerId}, ${STARTING_BALANCE_PAISE}) RETURNING id`;
  await sql`INSERT INTO wallet_transactions (wallet_id, type, amount_paise, idempotency_key)
             VALUES (${wallet!.id}, 'top_up', ${STARTING_BALANCE_PAISE}, ${`fixture-top-up:${playerId}`})`;
  await sql`INSERT INTO operating_hours (court_id, weekday, opens_at, closes_at, slot_minutes)
             SELECT ${courtId}::uuid, d, '06:00', '22:00', 60 FROM generate_series(0, 6) AS d`;
  return {
    ownerId,
    playerId,
    playerToken: player.token,
    courtId,
    async cleanup() {
      await sql`DELETE FROM wallet_transactions WHERE wallet_id IN (SELECT id FROM wallets WHERE profile_id IN (${ownerId}, ${playerId}))`;
      await sql`DELETE FROM bookings WHERE court_id = ${courtId}`;
      await sql`DELETE FROM wallets WHERE profile_id IN (${ownerId}, ${playerId})`;
      await sql`DELETE FROM price_rules WHERE court_id = ${courtId}`;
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

// The cached balance and what the ledger adds up to. They must always be equal.
export async function walletState(sql: postgres.Sql, profileId: string) {
  const [row] = await sql`
    SELECT w.balance_paise::int AS balance,
           COALESCE(SUM(CASE WHEN t.type IN ('top_up', 'refund', 'share_refund') THEN t.amount_paise ELSE -t.amount_paise END), 0)::int AS ledger
      FROM wallets w LEFT JOIN wallet_transactions t ON t.wallet_id = w.id
     WHERE w.profile_id = ${profileId}
     GROUP BY w.id`;
  return row as { balance: number; ledger: number };
}
