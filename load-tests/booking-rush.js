/* global __ENV */
// BKG-2 / NFR-4: 500 players try to book one slot at the same moment. Exactly one must win.
// Run only against the local API, never against a free host:
//   pnpm --filter api build                                (once, and after code changes)
//   BOOKING_RATE_LIMIT=1000 pnpm --filter api start       (in one terminal; the default limit would throttle the rush)
//   pnpm --filter api db:seed                              (once)
//   k6 run -e SUPABASE_ANON_KEY=... -e SUPABASE_SERVICE_ROLE_KEY=... load-tests/booking-rush.js
// Uses the seeded court. setup() creates a few real Supabase users (local only, and left behind), signs them in,
// gives them a profile and some simulated wallet money through the API. The 500 virtual users then share those logins.
import http from 'k6/http';
import { sleep } from 'k6';
import { Counter } from 'k6/metrics';

const API_URL = __ENV.API_URL || 'http://localhost:3000';
const SUPABASE_URL = __ENV.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY = __ENV.SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = __ENV.SUPABASE_SERVICE_ROLE_KEY;
const COURT_ID = '00000000-0000-4000-8000-0000000000c1'; // badminton, 06:00-22:00 IST, 60-minute slots
const USERS = 500;
const LOGINS = 25; // real accounts shared by the virtual users

const created = new Counter('booking_created');
const conflicts = new Counter('booking_conflict');
const serverErrors = new Counter('booking_server_error');
const throttled = new Counter('booking_throttled'); // 429: start the API with a higher BOOKING_RATE_LIMIT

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
    booking_throttled: ['count==0'],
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
  return { slot: { courtId: COURT_ID, sport: 'badminton', startTime, endTime }, tokens: createLogins() };
}

function createLogins() {
  if (!ANON_KEY || !SERVICE_ROLE_KEY) throw new Error('Pass -e SUPABASE_ANON_KEY=... and -e SUPABASE_SERVICE_ROLE_KEY=...');
  const json = { 'content-type': 'application/json' };
  const admin = { ...json, apikey: SERVICE_ROLE_KEY, authorization: `Bearer ${SERVICE_ROLE_KEY}` };
  const tokens = [];
  for (let i = 0; i < LOGINS; i++) {
    const email = `rush-${Date.now()}-${i}@example.test`;
    const password = `pw-${Math.random()}`;
    const created = http.post(`${SUPABASE_URL}/auth/v1/admin/users`, JSON.stringify({ email, password, email_confirm: true }), { headers: admin });
    const login = http.post(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, JSON.stringify({ email, password }), { headers: { ...json, apikey: ANON_KEY } });
    const token = login.json('access_token');
    if (created.status !== 200 || !token) throw new Error(`Could not create login ${i}: ${created.status} / ${login.status}`);
    const profile = http.patch(`${API_URL}/v1/me`, JSON.stringify({ role: 'player', name: `Rush ${i}` }), { headers: { ...json, authorization: `Bearer ${token}` } });
    if (profile.status !== 200) throw new Error(`Could not create profile ${i}: ${profile.status}`);
    // The slot costs money (simulated), so every login needs enough in the wallet to be the winner.
    const topUp = http.post(`${API_URL}/v1/me/wallet/top-up`, JSON.stringify({ amountPaise: 100_000 }), { headers: { ...json, authorization: `Bearer ${token}` } });
    if (topUp.status !== 201) throw new Error(`Could not top up wallet ${i}: ${topUp.status}`);
    tokens.push(token);
  }
  return tokens;
}

export default function ({ slot, tokens }) {
  // Opening 500 connections in the same instant overflows the accept queue of a Windows laptop's loopback,
  // and the refused connections never reach the API (a bare Node server that only replies 409 does the same).
  // So spread the arrivals over about a second. The requests still pile up on one slot.
  sleep(Math.random());
  const res = http.post(`${API_URL}/v1/bookings`, JSON.stringify(slot), {
    headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[(__VU - 1) % tokens.length]}` },
  });
  if (res.status === 201) created.add(1);
  else if (res.status === 409) conflicts.add(1);
  else if (res.status === 429) throttled.add(1);
  else serverErrors.add(1);
}
