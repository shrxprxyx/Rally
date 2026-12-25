# Rally

Rally is an Android app for booking sports courts and finding players. Other apps help you book a game; this one makes sure it actually happens, by replacing players who drop out.

Full requirements: [docs/Court App Software Requirements Specification.md](docs/Court%20App%20Software%20Requirements%20Specification.md)

## Scope

**In scope:** court discovery and booking, matchmaking, cost splitting, Game Rescue, QR check-in, reliability scores, and tools for court owners. Sports: badminton, football, basketball, tennis and pickleball.

**Out of scope:** AI features, real payments, app store release and iPhone push notifications.

**Constraints:** one developer on Windows, ₹0 cost with no payment card on any service, everything runs locally for now.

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

## Where it stands

Phase 1 (booking) is under way, with plans per part in [docs/phase-1](docs/phase-1/README.md). The API, wallet, owner catalogue and mobile foundation are built. The player app is built up to the profile screen: courts and their details, day and slot picking, booking, wallet, my bookings with cancel (the refund is shown before confirming), and the profile with photo, sports and home location. What remains is the real phone test of the player flow and the owner screens.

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

In a second window, with the phone connected by USB:

```powershell
adb reverse tcp:3000 tcp:3000       # phone reaches the API
adb reverse tcp:54321 tcp:54321     # phone reaches Supabase
cd mobile
npx expo run:android
```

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

API tests sign in real test users, so start the local Supabase stack first (`supabase start`) and fill the Supabase keys in `.env` from `supabase status -o env`. Court photos and profile photos (under `profiles/<id>/`) use a `court-images` storage bucket declared in `supabase/config.jsonc`; `supabase start` creates it, and on a stack that is already running `supabase seed buckets` does. The API checks logins against Supabase's published signing keys, so a hosted project must use asymmetric JWT signing keys.
