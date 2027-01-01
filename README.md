# Rally

Rally is an Android app for booking sports courts and finding players. Other apps help you book a game; this one makes sure it actually happens, by replacing players who drop out.

Full requirements: [docs/Court App Software Requirements Specification.md](docs/Court%20App%20Software%20Requirements%20Specification.md)

## Scope

**In scope:** court discovery and booking, matchmaking, cost splitting, Game Rescue, QR check-in, reliability scores, and tools for court owners. Sports: badminton, football, basketball, tennis and pickleball.

**Out of scope:** AI features, real payments, app store release and iPhone push notifications.

**Constraints:** one developer on Windows, ₹0 cost with no payment card on any service, everything runs locally for daily work. A free demo deploy (Render and hosted Supabase) was run once on 1 Jan 2027 (see [Deploying](#deploying)).

## Roles

| Role | Can do |
| --- | --- |
| Player | Book courts, create and join games, check in, review courts and players |
| Court Owner | Manage own facilities, courts, prices, slots, bookings and refunds |
| Developer (admin) | Approve or reject facilities in the Supabase dashboard (no in-app admin screens) |

## Tech stack

Everything is TypeScript, so the app and the API share the same types and validation rules.

| Part | Choice |
| --- | --- |
| Mobile app | React Native + Expo, Expo Router, NativeWind, TanStack Query |
| API | NestJS, Zod, Drizzle ORM |
| Database | PostgreSQL + PostGIS |
| Login, images, live updates | Supabase Auth, Storage and Realtime |
| Push | Firebase Cloud Messaging + `expo-notifications` |
| Tests | Vitest, Supertest and k6 |
| App builds | Android Studio, JDK 17 and Gradle (local APKs) |
| CI | GitHub Actions |

## Repository layout

One repository, three packages. Each is created when its phase starts (spec section 11).

| Package | Purpose |
| --- | --- |
| `shared` | Zod schemas, business-rule constants (`rules.ts`) and the refund rule (`refundAmount`), used by app and API. Run `pnpm -r build` after changing it, because the API and app read its built output |
| `api` | NestJS API. All business rules run here, never in the app |
| `mobile` | React Native + Expo app |

Outside the packages: `load-tests` holds the k6 scripts (`booking-rush.js`, `normal-load.js`), `render.yaml` is the Render blueprint for the demo deploy, and `supabase` holds the local stack's config.

## Where it stands

Phase 1 (booking) is done and tagged `phase-1`, with plans per part in [docs/phase-1](docs/phase-1/README.md) and the review in [docs/phase-1-review.md](docs/phase-1-review.md). Parts 1 to 11 are built, and the acceptance run on a real phone passed on 27 Dec 2026: an owner registers a facility and a court, the developer verifies it, a player books it, the owner cancels with a full refund, and a blocked time range stops bookings.

- **API:** accounts and roles, courts, prices and slots, booking with a simulated wallet, refunds, owner approval and cancel, maintenance blocks, owner analytics, and the expiry job. Every endpoint checks login, role and ownership, validates input with Zod, and paginates lists.
- **Player app:** courts, court details, day and slot picking, booking, wallet, my bookings with cancel (the refund is shown first), and the profile.
- **Owner app:** facilities, courts, photos, hours and prices, bookings with accept, decline and cancel, maintenance blocks, and the dashboard.
- **Phase 1 gate:** the double-booking test passes. 500 users sending one slot at once ended with exactly one booking, three runs out of three.

Part 11 (hardening and first deploy) is done: the full test suite, the booking rush, a read-endpoint load check, the endpoint review, Row Level Security on every table, a secrets scan of the history, and a first deploy with a release APK on a phone. On the hosted deploy an owner registered a facility and a court, the developer verified it, and a player booked a slot. The court photo upload and owner cancel with refund were not re-run there. Phase 2 (games) is next.

## Build plan

Finish each phase before starting the next (spec section 15).

| Phase | Build |
| --- | --- |
| 0. Risk test | Near-empty app with styling, location, QR scan, Get Directions and a test notification, as a release APK on a device |
| 1. Booking | Accounts, courts, booking, wallet, owner tools. The double-booking test must pass |
| 2. Games | Games, cost splitting, check-in, reliability, Game Rescue, push, live updates |
| 3. Extras | Team balancer, reviews, waitlist, discounts, fair meeting point, in-app map, full analytics |
| 4. Release | Load tests, deployment, CD and polish |

## Requirements

Node 22, pnpm, Git, JDK 17, Android SDK (Android Studio), Docker Desktop. Set `ANDROID_HOME` and `JAVA_HOME` (JDK 17). Use a short path outside OneDrive.

## Setup

```powershell
pnpm install
cp .env.example .env    # then fill in the values
```

Anything starting with `EXPO_PUBLIC_` is visible inside the APK. Never put a secret there.

## Daily commands

Run from the repository root:

```powershell
npx supabase start                  # database, login, storage, live updates
pnpm --filter api db:migrate
pnpm --filter api db:seed            # sample facilities and courts (optional)
pnpm --filter api build:watch       # keeps api/dist up to date (leave running)
pnpm --filter api start:dev         # API on port 3000, restarts on rebuild
pnpm --filter api cron              # optional: calls the expiry tick every minute (needs INTERNAL_TICK_SECRET in .env)
```

`INTERNAL_TICK_SECRET` is any random string of 16 or more characters. Without it the tick is closed to everyone, and requests waiting for owner approval never expire locally.

`pnpm --filter api start` loads `../.env`, so use it only where that file exists. To run the built API without one, set the variables yourself and run `node api/dist/main.js` (this is what Render does). `.env.example` also lists the optional `PORT`, `TICK_URL`, `API_RATE_LIMIT` and `BOOKING_RATE_LIMIT`.

In a second window, with the phone connected by USB:

```powershell
adb reverse tcp:3000 tcp:3000       # phone reaches the API
adb reverse tcp:54321 tcp:54321     # phone reaches Supabase
cd mobile
npx expo run:android
```

## API routes

All routes start with `/v1` and need a Supabase access token, except the two marked public. Roles are enforced on the server: `/owner/*` is for court owners only, and the rest allow any signed-in user unless noted.

| Route | Who | Purpose |
| --- | --- | --- |
| `GET /health` | public | Health check |
| `POST /internal/tick` | public, needs `INTERNAL_TICK_SECRET` | Expire booking requests that waited too long for owner approval |
| `GET /me`, `PATCH /me` | any user | Read or update own profile |
| `POST /me/photo-upload` | any user | Get an upload URL for a profile photo |
| `GET /me/wallet`, `POST /me/wallet/top-up` | player, owner | Read the simulated wallet or add money |
| `GET /courts`, `GET /courts/:id`, `GET /courts/:id/slots` | player, owner | Find courts, see one court, and list its slots |
| `POST /bookings`, `GET /bookings`, `GET /bookings/:id`, `POST /bookings/:id/cancel` | player, owner | Book a slot, list or read own bookings, cancel with a refund |
| `POST /owner/facilities`, `GET /owner/facilities`, `GET /owner/facilities/:id`, `PATCH /owner/facilities/:id` | owner | Manage own facilities |
| `POST /owner/facilities/:id/courts`, `GET /owner/facilities/:id/courts` | owner | Add or list the courts of a facility |
| `PATCH /owner/courts/:id` | owner | Edit a court |
| `PUT /owner/courts/:id/prices`, `PUT /owner/courts/:id/hours` | owner | Replace a court's prices or opening hours |
| `POST /owner/courts/:id/uploads`, `POST /owner/courts/:id/images`, `DELETE /owner/courts/:id/images/:imageId` | owner | Get an upload URL, attach a photo, remove a photo |
| `GET /owner/courts/:id/blocks`, `POST /owner/courts/:id/blocks`, `DELETE /owner/courts/:id/blocks/:blockId` | owner | List, add or remove maintenance blocks |
| `GET /owner/bookings`, `POST /owner/bookings/:id/approve`, `/reject`, `/cancel` | owner | See bookings on own courts, accept, decline or cancel them |
| `GET /owner/analytics` | owner | Dashboard numbers |

## Build an APK

```powershell
cd mobile
npx expo prebuild --platform android
cd android
.\gradlew assembleRelease
```

The file appears in `mobile\android\app\build\outputs\apk\release\app-release.apk`. It is signed with a debug key, fine for demos but not the Play Store. The `android` folder is generated, so never edit or commit it.

## Dependency rules

- Install app libraries with `npx expo install`, never with `--force` or `--legacy-peer-deps`.
- Stay on one Expo SDK for the whole project.
- Add one native library at a time, then build and commit.
- If a build breaks, run inside `mobile`, in order: `npx expo-doctor`, `npx expo install --fix`, `npx expo start --clear`, `npx expo prebuild --clean --platform android`.

## Testing

The most important test sends many bookings for one slot and checks that exactly one succeeds. Run k6 load tests only against the local API, never against free hosts.

```powershell
pnpm -r lint
pnpm -r typecheck
pnpm -r --if-present test           # the same three checks CI runs
pnpm --filter api test double-booking   # one API test file, by name
```

The API tests include one per rule that matters most: `double-booking` (BKG-2), `ownership` and `owner-routes` (an owner gets 403 on another owner's court, and every `/owner` route is checked for login, role and ownership), `refunds`, `throttling`, and `rls` (Row Level Security is on for every table, and Supabase's REST endpoint shows and changes nothing). The `rls` test needs the database that Supabase's REST service reads. Locally that is `DATABASE_URL`. In CI the other tests use a separate PostgreSQL service, so CI sets `SUPABASE_DB_URL` for it.

Load tests need the API started with higher limits, because the defaults would throttle them. Start it in one window, then run k6 in another (the keys come from `.env`):

```powershell
$env:BOOKING_RATE_LIMIT = "1000"; pnpm --filter api start     # for booking-rush.js
$env:API_RATE_LIMIT = "100000"; pnpm --filter api start       # for normal-load.js
k6 run -e SUPABASE_ANON_KEY=... -e SUPABASE_SERVICE_ROLE_KEY=... load-tests/booking-rush.js
k6 run -e SUPABASE_ANON_KEY=... -e SUPABASE_SERVICE_ROLE_KEY=... load-tests/normal-load.js   # add -e DURATION=5m for the full NFR run
```

Both scripts create a few real test users in the local Supabase and leave them behind. Their headers say more.

API tests sign in real test users, so start the local Supabase stack first (`supabase start`) and fill the Supabase keys in `.env` from `supabase status -o env`. Court photos and profile photos (under `profiles/<id>/`) use a `court-images` storage bucket declared in `supabase/config.jsonc`; `supabase start` creates it, and on a stack that is already running `supabase seed buckets` does. The API checks logins against Supabase's published signing keys, so a hosted project must use asymmetric JWT signing keys.

## Deploying

The demo deploy uses the free tiers of hosted Supabase (database, login, photos) and Render (the API), as chosen in the spec. `render.yaml` is the Render blueprint, and `docs/deploy.md` has the steps: create the project, run the migrations, create the Render service, schedule the one-minute tick, and build a release APK that points at it. Hosted keys go in `.env.deploy` or in Render's dashboard, never in `.env` and never in Git. Daily work stays on the local stack.
