/* global __ENV */
// BKG-2 / NFR-4: 500 players try to book one slot at the same moment. Exactly one must win.
// Run only against the local API, never against a free host:
//   pnpm --filter api build && pnpm --filter api start     (in one terminal)
//   pnpm --filter api db:seed                              (once)
//   k6 run load-tests/booking-rush.js
// Uses the seeded player and court. Until part 3 adds real login, it sends the dev-only user header.
import http from 'k6/http';
import { sleep } from 'k6';
import { Counter } from 'k6/metrics';

const API_URL = __ENV.API_URL || 'http://localhost:3000';
const PLAYER_ID = '00000000-0000-4000-8000-000000000002';
const COURT_ID = '00000000-0000-4000-8000-0000000000c1'; // badminton, 06:00-22:00 IST, 60-minute slots
const USERS = 500;

const created = new Counter('booking_created');
const conflicts = new Counter('booking_conflict');
const serverErrors = new Counter('booking_server_error');

// 201 and 409 are both expected here, so k6 should not count 409 as a failed request.
http.setResponseCallback(http.expectedStatuses(201, 409));

export const options = {
  scenarios: {
    rush: { executor: 'per-vu-iterations', vus: USERS, iterations: 1, maxDuration: '2m' },
  },
  thresholds: {
    booking_created: ['count==1'],
    booking_conflict: [`count==${USERS - 1}`],
    booking_server_error: ['count==0'],
  },
};

// A random hour on a random day far ahead, so a repeat run does not find the slot already taken.
// Slots start on the hour in Asia/Kolkata (UTC+5:30), which is :30 past the hour in UTC.
// So UTC hours 0 to 15 at :30 are 06:00 to 21:00 IST, the last slot ending at closing time.
export function setup() {
  const day = new Date();
  day.setUTCDate(day.getUTCDate() + 30 + Math.floor(Math.random() * 3000));
  day.setUTCHours(Math.floor(Math.random() * 16), 30, 0, 0);
  const startTime = day.toISOString();
  const endTime = new Date(day.getTime() + 3_600_000).toISOString();
  return { courtId: COURT_ID, sport: 'badminton', startTime, endTime };
}

export default function (slot) {
  // Opening 500 connections in the same instant overflows the accept queue of a Windows laptop's loopback,
  // and the refused connections never reach the API (a bare Node server that only replies 409 does the same).
  // So spread the arrivals over about a second. The requests still pile up on one slot.
  sleep(Math.random());
  const res = http.post(`${API_URL}/v1/bookings`, JSON.stringify(slot), {
    headers: { 'content-type': 'application/json', 'x-dev-user-id': PLAYER_ID },
  });
  if (res.status === 201) created.add(1);
  else if (res.status === 409) conflicts.add(1);
  else serverErrors.add(1);
}
