/* global __ENV */
// NFR-1 to NFR-3: steady load on the read endpoints players use most. 100 requests per second, 95% under 300 ms, under 1% failed.
// Run only against the local API, never against a free host:
//   pnpm --filter api build                                (once, and after code changes)
//   API_RATE_LIMIT=100000 pnpm --filter api start          (in one terminal; the default per-person limit would throttle a few shared logins)
//   pnpm --filter api db:seed                              (once)
//   k6 run -e SUPABASE_ANON_KEY=... -e SUPABASE_SERVICE_ROLE_KEY=... load-tests/normal-load.js
// Phase 1 runs it for one minute as a quick check for slow queries. The formal NFR run is Phase 4: add -e DURATION=5m.
// setup() creates a few real Supabase users (local only, and left behind), signs them in and gives them a profile.
import http from 'k6/http';
import { check } from 'k6';

const API_URL = __ENV.API_URL || 'http://localhost:3000';
const SUPABASE_URL = __ENV.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY = __ENV.SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = __ENV.SUPABASE_SERVICE_ROLE_KEY;
const DURATION = __ENV.DURATION || '1m';
const RATE = Number(__ENV.RATE || 100);
const LOGINS = 5; // real accounts shared by the virtual users
const HERE = { lat: 13.0827, lng: 80.2707 }; // Chennai, where the seeded courts are

export const options = {
  scenarios: {
    reads: { executor: 'constant-arrival-rate', rate: RATE, timeUnit: '1s', duration: DURATION, preAllocatedVUs: 50, maxVUs: 300 },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<300'],
    // The same limit for each kind of request, so one slow query shows up by name.
    'http_req_duration{name:list}': ['p(95)<300'],
    'http_req_duration{name:list_free_at}': ['p(95)<300'],
    'http_req_duration{name:detail}': ['p(95)<300'],
    'http_req_duration{name:slots}': ['p(95)<300'],
  },
};

function ymd(daysAhead) {
  // A calendar day in Asia/Kolkata (UTC+5:30).
  const d = new Date(Date.now() + 5.5 * 3_600_000 + daysAhead * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function setup() {
  if (!ANON_KEY || !SERVICE_ROLE_KEY) throw new Error('Pass -e SUPABASE_ANON_KEY=... and -e SUPABASE_SERVICE_ROLE_KEY=...');
  const json = { 'content-type': 'application/json' };
  const admin = { ...json, apikey: SERVICE_ROLE_KEY, authorization: `Bearer ${SERVICE_ROLE_KEY}` };
  const tokens = [];
  for (let i = 0; i < LOGINS; i++) {
    const email = `load-${Date.now()}-${i}@example.test`;
    const password = `pw-${Math.random()}`;
    const created = http.post(`${SUPABASE_URL}/auth/v1/admin/users`, JSON.stringify({ email, password, email_confirm: true }), { headers: admin });
    const login = http.post(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, JSON.stringify({ email, password }), { headers: { ...json, apikey: ANON_KEY } });
    const token = login.json('access_token');
    if (created.status !== 200 || !token) throw new Error(`Could not create login ${i}: ${created.status} / ${login.status}`);
    const profile = http.patch(`${API_URL}/v1/me`, JSON.stringify({ role: 'player', name: `Load ${i}` }), { headers: { ...json, authorization: `Bearer ${token}` } });
    if (profile.status !== 200) throw new Error(`Could not create profile ${i}: ${profile.status}`);
    tokens.push(token);
  }
  const list = http.get(`${API_URL}/v1/courts?lat=${HERE.lat}&lng=${HERE.lng}&limit=50`, { headers: { authorization: `Bearer ${tokens[0]}` } });
  const courtIds = (list.json('items') || []).map((c) => c.id);
  if (list.status !== 200 || courtIds.length === 0) throw new Error(`No courts to test against: ${list.status}. Run pnpm --filter api db:seed.`);
  return { tokens, courtIds };
}

export default function ({ tokens, courtIds }) {
  const headers = { authorization: `Bearer ${tokens[__VU % tokens.length]}` };
  const court = courtIds[Math.floor(Math.random() * courtIds.length)];
  const day = ymd(Math.floor(Math.random() * 7));
  const pick = Math.random();
  let res;
  if (pick < 0.25) res = http.get(`${API_URL}/v1/courts?lat=${HERE.lat}&lng=${HERE.lng}`, { headers, tags: { name: 'list' } });
  else if (pick < 0.4) res = http.get(`${API_URL}/v1/courts?lat=${HERE.lat}&lng=${HERE.lng}&date=${day}&time=18:00`, { headers, tags: { name: 'list_free_at' } });
  else if (pick < 0.55) res = http.get(`${API_URL}/v1/courts/${court}`, { headers, tags: { name: 'detail' } });
  else res = http.get(`${API_URL}/v1/courts/${court}/slots?date=${day}`, { headers, tags: { name: 'slots' } });
  check(res, { 'status 200': (r) => r.status === 200 });
}
