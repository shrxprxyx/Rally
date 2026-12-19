import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createFixtures } from './db-fixtures.js';

const url = process.env.DATABASE_URL!;
const sql = postgres(url, { max: 1, onnotice: () => {} });
let f: Awaited<ReturnType<typeof createFixtures>>;

const book = (start: string, end: string, status = 'confirmed', kind = 'booking') =>
  sql`INSERT INTO bookings (court_id, profile_id, kind, sport, status, start_time, end_time)
      VALUES (${f.courtId}, ${f.playerId}, ${kind}::booking_kind, 'badminton', ${status}::booking_status, ${start}, ${end})`;

beforeAll(async () => {
  await runMigrations(url);
  f = await createFixtures(sql);
});

afterAll(async () => {
  await f.cleanup();
  await sql.end();
});

describe('no_double_booking constraint', () => {
  it('rejects an overlapping active booking', async () => {
    await book('2030-01-01T10:00:00Z', '2030-01-01T11:00:00Z');
    await expect(book('2030-01-01T10:30:00Z', '2030-01-01T11:30:00Z')).rejects.toMatchObject({ code: '23P01' });
  });

  it('allows back-to-back slots', async () => {
    await book('2030-01-02T10:00:00Z', '2030-01-02T11:00:00Z');
    await expect(book('2030-01-02T11:00:00Z', '2030-01-02T12:00:00Z')).resolves.toBeDefined();
  });

  it('does not let a cancelled booking block the slot', async () => {
    await book('2030-01-03T10:00:00Z', '2030-01-03T11:00:00Z', 'cancelled');
    await expect(book('2030-01-03T10:00:00Z', '2030-01-03T11:00:00Z')).resolves.toBeDefined();
  });

  it('blocks a booking that overlaps a maintenance block', async () => {
    await book('2030-01-04T10:00:00Z', '2030-01-04T11:00:00Z', 'confirmed', 'maintenance');
    await expect(book('2030-01-04T10:00:00Z', '2030-01-04T11:00:00Z')).rejects.toMatchObject({ code: '23P01' });
  });

  it('allows the same time on a different court', async () => {
    const other = await createFixtures(sql);
    try {
      await book('2030-01-05T10:00:00Z', '2030-01-05T11:00:00Z');
      await expect(
        sql`INSERT INTO bookings (court_id, profile_id, sport, status, start_time, end_time)
            VALUES (${other.courtId}, ${other.playerId}, 'badminton', 'confirmed', '2030-01-05T10:00:00Z', '2030-01-05T11:00:00Z')`,
      ).resolves.toBeDefined();
    } finally {
      await other.cleanup();
    }
  });
});
