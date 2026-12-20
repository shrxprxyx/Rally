# Court App: Software Requirements Specification

Dec 17, 2026 · @sushmi

## 1. Introduction

Court App (working title) is an Android app for booking sports courts and finding players. Other apps help you book a game; this one makes sure it actually happens, by replacing players who drop out.

**In scope:** court discovery and booking, matchmaking, cost splitting, Game Rescue, QR check-in, reliability scores, and tools for court owners. Supported sports are badminton, football, basketball, tennis and pickleball.

**Out of scope:** AI features, real payments, app store release and iPhone push notifications.

### Constraints

- One developer, working on Windows.
- ₹0 cost, with no payment card added to any service.
- Everything runs locally for now. Continuous deployment comes later.

### Terms

| Term | Meaning |
| --- | --- |
| Facility | A venue run by a Court Owner, with one or more courts |
| Booking | A court reserved for a time range |
| Game | A booking opened to other players, with a set number of spots |
| Host | The player who created the game |
| Game Rescue | The rules that find a replacement when a spot is empty |
| Reliability score | Share of committed games a player actually attended |
| Share | One player’s part of the court price |

## 2. Users and roles

The app has two roles, Player and Court Owner. Owner verification is done by hand by the developer, so no admin screens are needed.

| Role | Can do | Cannot do |
| --- | --- | --- |
| Player | Book courts, create and join games, check in, review courts and players | Manage facilities or see other players’ bookings |
| Court Owner | Manage own facilities, courts, prices, slots, bookings and refunds | Touch another owner’s facility, or appear in search before verification |
| Developer (admin) | Approve or reject facilities in the Supabase dashboard | Use any in-app admin screen |

## 3. Functional requirements

No feature is cut. The phase number says when each one is built (section 15).

### 3.1 Accounts and profiles

| ID | Requirement | Phase |
| --- | --- | --- |
| ACC-1 | Register and log in with email and password | 1 |
| ACC-2 | Choose a role at sign-up: Player or Court Owner | 1 |
| ACC-3 | Set name, photo, home location, sports, and a skill level from 1 to 5 per sport | 1 |
| ACC-4 | Set weekly availability, used for matchmaking and rescue invites | 2 |

### 3.2 Court discovery

| ID | Requirement | Phase |
| --- | --- | --- |
| DIS-1 | List verified courts by straight-line distance from the player | 1 |
| DIS-2 | Filter by sport, price, availability and rating | 1 |
| DIS-3 | Show court details, images, price and live slots | 1 |
| DIS-4 | Open Google Maps from a Get Directions button | 1 |
| DIS-5 | Show court pins on a map inside the app | 3 |
| DIS-6 | Suggest the court with the shortest longest trip for a group (fair meeting point) | 3 |

### 3.3 Booking

| ID | Requirement | Phase |
| --- | --- | --- |
| BKG-1 | Book a free slot, confirmed instantly by default | 1 |
| BKG-2 | Never allow two active bookings for the same court and time | 1 |
| BKG-3 | View upcoming and past bookings | 1 |
| BKG-4 | Cancel a booking and refund by the policy in section 4 | 1 |
| BKG-5 | Pay and receive refunds through a wallet labelled “simulated payment” | 1 |
| BKG-6 | Join a waitlist for a taken slot | 3 |

### 3.4 Games and matchmaking

| ID | Requirement | Phase |
| --- | --- | --- |
| GAM-1 | Create a game from a booking, with player count and skill range | 2 |
| GAM-2 | Find games and players by location, sport, skill and availability | 2 |
| GAM-3 | Invite players, and join or leave games | 2 |
| GAM-4 | Split the court price between participants | 2 |
| GAM-5 | Confirm attendance before the game | 2 |
| GAM-6 | Track participants and their confirmation status | 2 |
| GAM-7 | Form teams by hand, or balance them automatically by skill | 3 |

### 3.5 Game Rescue and reliability

| ID | Requirement | Phase |
| --- | --- | --- |
| RES-1 | Show a live status on every game | 2 |
| RES-2 | Find and rank replacement players automatically | 2 |
| RES-3 | Send invites in rounds, and give the spot to the first to accept | 2 |
| RES-4 | Refund the leaving player when a replacement joins | 2 |
| RES-5 | Let the host play short-handed or cancel if rescue fails | 2 |
| REL-1 | Check in by scanning the court’s QR code | 2 |
| REL-2 | Calculate and show each player’s reliability score | 2 |

### 3.6 Court Owner tools

| ID | Requirement | Phase |
| --- | --- | --- |
| OWN-1 | Register a facility and submit it for verification | 1 |
| OWN-2 | Set location from the phone, or by entering coordinates | 1 |
| OWN-3 | Add courts, sports, images and descriptions | 1 |
| OWN-4 | Set operating hours and slot length | 1 |
| OWN-5 | Set prices by sport and time | 1 |
| OWN-6 | Block slots for maintenance | 1 |
| OWN-7 | View bookings, and cancel them with a refund | 1 |
| OWN-8 | Turn on approval, then approve or reject requests | 1 |
| OWN-9 | See basic revenue and occupancy | 1 |
| OWN-10 | Show or print a QR code for each court | 2 |
| OWN-11 | Set automatic last-minute discounts for unsold slots | 3 |
| OWN-12 | See full analytics: peak hours, cancellations and trends | 3 |

### 3.7 Reviews and notifications

| ID | Requirement | Phase |
| --- | --- | --- |
| REV-1 | Rate and review a court after a completed booking | 3 |
| REV-2 | Rate players after a shared game | 3 |
| NOT-1 | Show an in-app notification list | 1 |
| NOT-2 | Send push notifications for bookings, games and rescue invites | 2 |
| NOT-3 | Update slots and game status live, without a manual refresh | 2 |

## 4. Business rules

Every number here lives in one file, `shared/src/constants/rules.ts`, so it can change without hunting through code. These values are defaults until confirmed (section 15).

### 4.1 Booking and refunds

| Situation | Rule |
| --- | --- |
| Booking a slot | Confirmed instantly, unless the owner turned on approval |
| Approval request | Holds the slot, and expires after 30 minutes with a full refund |
| Player cancels more than 6 hours before | 100% refund |
| Player cancels 2 to 6 hours before | 50% refund |
| Player cancels less than 2 hours before | No refund |
| Owner rejects or cancels | 100% refund |
| A 50% refund of an odd number of paise | Rounds down to a whole paisa. Exactly 6 hours and exactly 2 hours before both count as the 50% band |
| Waitlisted slot opens up | Held for the next person for 10 minutes |

### 4.2 Game status

The first matching row wins. Status is recalculated every minute, and whenever someone joins, leaves or confirms.

| Order | Status | Condition |
| --- | --- | --- |
| 1 | Cancelled or Completed | The game was cancelled, or its end time has passed |
| 2 | Confirmed (green) | Every spot is filled and everyone has confirmed |
| 3 | Rescue Mode (red) | A player dropped out and is not replaced, or a spot is open 2 hours before |
| 4 | At Risk (yellow) | 3 hours or less to go, with an open spot or an unconfirmed player |
| 5 | Scheduled (grey) | Anything else, such as a new game still filling up |

### 4.3 Game Rescue

- **Who qualifies:** plays the same sport, is available, has no clashing game, lives within 5 km of the court, and is within one skill level.
- **Ranking:** highest reliability first, then nearest. New players rank as if they scored 75.
- **Rounds:** 3 invites at a time, with 10 minutes to accept.
- **Winner:** the first to accept gets the spot. Later taps see “spot already filled”.
- **Stop:** no candidates remain, or the game starts in under 30 minutes. The host then decides.

### 4.4 Cost splitting

- The host pays the full court price when booking. Each joining player pays the host one share.
- Share = price ÷ number of players, rounded down to a whole paisa. The host covers the remainder.
- If a replacement joins, they pay the share and the leaving player gets 100% back.
- If nobody joins, the refund table in 4.1 applies to the leaving player’s share, paid by the host.

### 4.5 Check-in and reliability

- Check-in opens 30 minutes before the game and closes 15 minutes after it starts.
- The player must scan the court’s QR code within 200 metres of the court. This stops people using a photo of the code from home.
- Score = games attended ÷ games committed × 100, over the last 20 games.
- Leaving more than 6 hours before does not count as a commitment. Leaving later counts as missed.
- Players with fewer than 3 counted games show as “New player”.

### 4.6 Team balancer

Try every split into two equal teams and keep the one with the smallest difference in total skill. Ten players give only 126 splits, so checking all of them is fast enough.

## 5. Non-functional requirements

The design target is 10,000+ registered users and 100+ requests per second, proven by a local load test.

| ID | Area | Requirement |
| --- | --- | --- |
| NFR-1 | Throughput | Sustain 100 requests per second for 5 minutes on the developer’s laptop |
| NFR-2 | Speed | 95% of API responses under 300 ms at that load |
| NFR-3 | Errors | Under 1% failed requests at that load |
| NFR-4 | Correctness | Zero double bookings when 500 users request the same slot |
| NFR-5 | Scaling | API keeps no state in memory, so more copies can be added |
| NFR-6 | Access | Every endpoint checks login, role and ownership on the server |
| NFR-7 | Database access | Row Level Security on every table, with no direct access from the app |
| NFR-8 | Safe retries | Booking, joining and paying accept an idempotency key |
| NFR-9 | Abuse | Rate limits on login, booking and invite endpoints |
| NFR-10 | Privacy | Other players see an approximate distance, never exact coordinates |
| NFR-11 | Lists | Every list endpoint is paginated, with 20 items by default |
| NFR-12 | Time | Store times in UTC and show them in Asia/Kolkata |
| NFR-13 | Money | Store amounts as whole paise, never decimals |
| NFR-14 | Secrets | No keys in Git; use `.env` files and GitHub Secrets |

Free hosting will not meet this target. It is only for the demo, so the load test runs locally (section 13).

## 6. Tech stack

Everything is TypeScript, so the app and the API share the same types and validation rules.

| Part | Choice | Why |
| --- | --- | --- |
| Mobile app | React Native + Expo, with Expo Router | One codebase, and tested library versions per SDK |
| Styling | NativeWind | Tailwind-style classes; `StyleSheet` is the backup |
| Server data | TanStack Query | Caching, loading states and refetching |
| API | NestJS | Modules and guards suit many features and two roles |
| Validation | Zod | One schema used by both app and API |
| Database access | Drizzle ORM | Stays close to SQL for PostGIS and transactions |
| Database | PostgreSQL + PostGIS | Distance search, and constraints that block double bookings |
| Login, images, live updates | Supabase Auth, Storage and Realtime | Saves building these from scratch |
| Timed jobs | Supabase Cron | Calls the API every minute, even on sleeping free hosts |
| Location | `expo-location` + Google Maps links | No API key or billing account |
| QR scanning | `expo-camera` | Maintained by Expo |
| Push | Firebase Cloud Messaging + `expo-notifications` | Free, and needs no Expo cloud service |
| In-app map (phase 3) | MapLibre + OpenFreeMap | No API key; confirm the tile provider’s terms first |
| Tests | Jest, Supertest and k6 | Unit, API and load tests |
| App builds | Android Studio, JDK 17 and Gradle | Local APKs, with no EAS and no monthly limit |
| CI | GitHub Actions | Free on public repositories with standard runners |
| Hosting (later) | Render + hosted Supabase | Free tiers, for the demo only |

### Free-tier limits that affect the design

| Service | Limit | Effect |
| --- | --- | --- |
| [Supabase](https://supabase.com/pricing) | 500 MB database, 1 GB files, 5 GB egress | Compress images before upload |
| [Supabase](https://supabase.com/pricing) | Pauses after 1 week of inactivity | Open the project a few days before any review |
| [Supabase Realtime](https://supabase.com/docs/guides/realtime/limits) | 200 connections at once | Subscribe only on the screen in use |
| [Render](https://render.com/docs/free) | Sleeps after 15 minutes without traffic | The every-minute cron call keeps it awake |
| [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | Free standard runners on public repositories | Keep the repository public |

Limits were checked on 17 December 2026 and may change.

## 7. System architecture

*Diagram: All business rules run in the API, never in the app (System architecture)*

The app reads and writes all data through the API. It uses Supabase directly only to log in, upload images through signed links, and listen for live updates.

- **Live updates:** after a change, the API broadcasts a short “this court changed” or “this game changed” message. The app then refetches from the API, so no private data travels in the broadcast.
- **Timed work:** cron calls one protected endpoint every minute. Running it twice must be harmless.
- **Locally:** Supabase runs in Docker through its CLI, and the API runs on the laptop.

## 8. Main flows

### 8.1 Booking a court

*Diagram: The database decides who gets the slot (Booking flow)*

If two players tap at the same moment, PostgreSQL rejects the second insert. The app never decides whether a slot is free.

### 8.2 Game Rescue

*Diagram: Game Rescue keeps inviting until the spot is filled (Game Rescue flow)*

The accept step locks the game row, counts the filled spots again, then adds the player and moves the money in one transaction.

### 8.3 Owner verification

1. The owner registers a facility with its address, location and images. Its status is `pending`.
2. The owner can set up courts and prices, but players cannot see them.
3. The developer checks the details and sets the status to `verified` or `rejected` in the Supabase dashboard.
4. Verified facilities appear in search. Rejected owners see the reason and can resubmit.

### 8.4 Check-in

1. The player opens the game and scans the QR code at the court.
2. The app sends the code and the phone’s location to the API.
3. The API checks the court, the time window and the distance.
4. The player is marked as attended. After the game, reliability scores are updated.

## 9. Data model

*Diagram: Bookings connect the court side to the player side (Core tables and how they relate)*

Every table also has `id` (UUID) and `created_at`. `profiles.id` is the same value as the Supabase login ID. A booking can have at most one game.

### Supporting tables

| Table | Holds | Key columns |
| --- | --- | --- |
| `player_sports` | Sports and skill per player | `profile_id`, `sport`, `skill_level` |
| `player_availability` | Weekly free times | `profile_id`, `weekday`, `start_time`, `end_time` |
| `court_sports` | Sports each court supports | `court_id`, `sport` |
| `court_images` | Image paths and order | `court_id`, `path`, `position` |
| `operating_hours` | Opening times per weekday | `court_id`, `weekday`, `opens_at`, `closes_at` |
| `price_rules` | Price by sport, day and time | `court_id`, `sport`, `weekday`, `start_time`, `end_time`, `price_paise` |
| `game_invites` | Invites sent by the host | `game_id`, `player_id`, `status` |
| `discount_rules` | Last-minute discounts | `court_id`, `hours_before`, `percent` |
| `waitlist_entries` | Queue for a taken slot | `court_id`, `start_time`, `profile_id`, `status`, `expires_at` |
| `court_reviews` | Court ratings | `booking_id`, `profile_id`, `rating`, `comment` |
| `player_reviews` | Player ratings | `game_id`, `reviewer_id`, `player_id`, `rating` |
| `notifications` | In-app messages | `profile_id`, `type`, `payload`, `read_at` |
| `device_tokens` | Push tokens | `profile_id`, `token` |
| `idempotency_keys` | Saved responses for safe retries | `profile_id`, `key`, `response` |

### Status values

| Column | Values |
| --- | --- |
| `facilities.verification_status` | pending, verified, rejected |
| `bookings.kind` | booking, maintenance |
| `bookings.status` | held, pending, confirmed, completed, cancelled, rejected, expired |
| `games.status` | scheduled, at\_risk, rescue, confirmed, completed, cancelled |
| `game_participants.status` | joined, confirmed, attended, missed, left |
| `rescue_invites.status` | sent, accepted, declined, expired |

### The rule that blocks double bookings

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE bookings ADD CONSTRAINT no_double_booking
EXCLUDE USING gist (
  court_id WITH =,
  tstzrange(start_time, end_time) WITH &&
) WHERE (status IN ('held', 'pending', 'confirmed'));
```

Maintenance blocks are saved in the same table, so a booking can never overlap one. Back-to-back slots are allowed, because a range includes its start but not its end.

### Indexes

- `facilities.location` and `profiles.home_location`: GiST, for distance search
- `games (status, sport)`: for matchmaking and the cron job
- `game_participants (player_id, game_id)`: unique, so nobody joins twice
- `rescue_invites (game_id, status)`: for rescue rounds
- `wallet_transactions (idempotency_key)`: unique, so money never moves twice

## 10. API endpoints

All paths start with `/v1`. Every endpoint needs a login token except `/health` and `/internal/tick`.

| Method and path | Who | Purpose |
| --- | --- | --- |
| `GET /me`, `PATCH /me` | Any | Read or update own profile, sports and availability |
| `POST /me/devices` | Any | Save a push token |
| `GET /me/notifications` | Any | List notifications |
| `GET /me/wallet` | Any | Balance and history |
| `GET /courts` | Player | Nearby courts, with filters |
| `GET /courts/:id` | Player | Court details |
| `GET /courts/:id/slots?date=` | Player | Free and taken slots |
| `POST /bookings` | Player | Book a slot |
| `GET /bookings` | Player | Own bookings |
| `POST /bookings/:id/cancel` | Player | Cancel and refund |
| `POST /waitlist` | Player | Join a waitlist |
| `POST /games`, `GET /games` | Player | Create or find games |
| `GET /games/:id` | Player | Game details, participants and status |
| `POST /games/:id/join`, `/leave`, `/confirm` | Player | Change own participation |
| `POST /games/:id/invites` | Host | Invite a player |
| `POST /games/:id/check-in` | Participant | Check in with QR token and location |
| `POST /games/:id/teams/balance` | Host | Create even teams |
| `POST /games/:id/resolve` | Host | Play short-handed or cancel |
| `GET /players` | Player | Find players |
| `POST /rescue-invites/:id/accept`, `/decline` | Invited player | Answer a rescue invite |
| `POST /reviews` | Player | Review a court or player |
| `POST /owner/facilities`, `PATCH /owner/facilities/:id` | Owner | Register or edit a facility |
| `POST /owner/facilities/:id/courts`, `PATCH /owner/courts/:id` | Owner | Add or edit courts |
| `PUT /owner/courts/:id/hours`, `/prices` | Owner | Set opening hours and prices |
| `POST /owner/courts/:id/blocks` | Owner | Block time for maintenance |
| `POST /owner/uploads` | Owner | Get a signed image upload link |
| `GET /owner/courts/:id/qr` | Owner | Get the court’s QR code |
| `GET /owner/bookings` | Owner | Bookings for own courts |
| `POST /owner/bookings/:id/approve`, `/reject`, `/cancel` | Owner | Manage a booking |
| `GET /owner/analytics` | Owner | Revenue and occupancy |
| `POST /internal/tick` | Cron, with a secret header | Update statuses, rescue rounds and expiries |
| `GET /health` | Public | Health check |

### Error codes

| Status | When |
| --- | --- |
| 400 | Input fails Zod validation |
| 401 | Missing or invalid token |
| 403 | Wrong role, or not the owner |
| 404 | Not found |
| 409 | Slot taken, spot filled, or clashing game |
| 422 | A business rule blocks it, such as a low wallet balance |
| 429 | Too many requests |

## 11. Folder structure

One repository holds three packages: `mobile`, `api` and `shared`. Create files when their phase starts, not all at once.

### 11.1 Root

```text
court-app/
├── .github/workflows/ci.yml
├── api/
├── mobile/
├── shared/
├── supabase/
│   ├── config.toml            # created by the Supabase CLI
│   └── cron.sql               # calls /v1/internal/tick every minute
├── load-tests/
│   ├── normal-load.js
│   └── booking-rush.js
├── .env.example
├── .gitignore                 # .env, node_modules, dist, mobile/android
├── .npmrc                     # node-linker=hoisted
├── .nvmrc                     # Node version used locally and in CI
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── README.md
```

### 11.2 Shared

```text
shared/
├── package.json               # name: @court-app/shared
├── tsconfig.json
└── src/
    ├── index.ts
    ├── constants/
    │   ├── rules.ts           # every number from section 4
    │   └── sports.ts
    └── schemas/
        ├── profile.schema.ts
        ├── facility.schema.ts
        ├── court.schema.ts
        ├── booking.schema.ts
        ├── game.schema.ts
        ├── rescue.schema.ts
        ├── review.schema.ts
        └── wallet.schema.ts
```

### 11.3 API

```text
api/
├── package.json
├── nest-cli.json
├── tsconfig.json
├── drizzle.config.ts
├── drizzle/                       # generated and custom SQL migrations
│   ├── 0000_extensions.sql        # postgis, btree_gist
│   ├── 0001_core_tables.sql
│   └── 0002_no_double_booking.sql
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── config/env.ts              # validates environment variables
│   ├── common/
│   │   ├── guards/auth.guard.ts
│   │   ├── guards/roles.guard.ts
│   │   ├── guards/court-owner.guard.ts
│   │   ├── guards/internal.guard.ts
│   │   ├── decorators/current-user.decorator.ts
│   │   ├── decorators/roles.decorator.ts
│   │   ├── pipes/zod-validation.pipe.ts
│   │   ├── interceptors/idempotency.interceptor.ts
│   │   └── filters/http-exception.filter.ts
│   ├── db/
│   │   ├── db.module.ts
│   │   ├── migrate.ts
│   │   ├── seed.ts                # sample facilities and courts
│   │   └── schema/
│   │       ├── index.ts
│   │       ├── profiles.ts
│   │       ├── facilities.ts
│   │       ├── courts.ts
│   │       ├── bookings.ts
│   │       ├── games.ts
│   │       ├── rescue.ts
│   │       ├── wallet.ts
│   │       ├── reviews.ts
│   │       ├── waitlist.ts
│   │       ├── notifications.ts
│   │       └── idempotency.ts
│   └── modules/
│       ├── health/health.controller.ts
│       ├── profiles/
│       ├── facilities/
│       ├── courts/                # plus slots.service.ts, pricing.service.ts
│       ├── bookings/              # plus refund-policy.ts
│       ├── games/                 # plus game-status.ts, team-balancer.ts
│       ├── rescue/                # plus candidate-ranking.ts
│       ├── check-in/              # plus reliability.ts
│       ├── wallet/
│       ├── waitlist/
│       ├── reviews/
│       ├── notifications/         # plus fcm.service.ts
│       ├── realtime/realtime.service.ts
│       ├── analytics/
│       └── jobs/                  # jobs.controller.ts, tick.service.ts
└── test/
    ├── setup.ts
    ├── double-booking.e2e-spec.ts
    ├── rescue-accept.e2e-spec.ts
    ├── ownership.e2e-spec.ts
    └── refunds.e2e-spec.ts
```

Each feature folder follows the same pattern. For bookings:

```text
bookings/
├── bookings.module.ts
├── bookings.controller.ts         # routes only
├── bookings.service.ts            # business logic and transactions
├── bookings.repository.ts         # database queries
├── refund-policy.ts               # pure function, no database
└── refund-policy.spec.ts
```

Keep the rules (`refund-policy.ts`, `game-status.ts`, `candidate-ranking.ts`, `reliability.ts`, `team-balancer.ts`) as pure functions, each with a matching `.spec.ts` file. They are the easiest parts to test and explain.

### 11.4 Mobile

```text
mobile/
├── app.config.ts
├── babel.config.js
├── metro.config.js
├── tailwind.config.js
├── global.css
├── package.json
├── tsconfig.json
├── google-services.json           # from Firebase, not committed
├── assets/
├── app/                           # each file is a screen
│   ├── _layout.tsx                # providers and login redirect
│   ├── (auth)/
│   │   ├── login.tsx
│   │   ├── register.tsx
│   │   └── profile-setup.tsx
│   ├── (player)/
│   │   ├── _layout.tsx            # tabs: Courts, Games, Bookings, Profile
│   │   ├── courts/index.tsx
│   │   ├── courts/[id].tsx
│   │   ├── games/index.tsx
│   │   ├── games/create.tsx
│   │   ├── games/[id].tsx
│   │   ├── games/[id]/check-in.tsx
│   │   ├── bookings/index.tsx
│   │   ├── bookings/[id].tsx
│   │   ├── players/index.tsx
│   │   ├── rescue/[inviteId].tsx
│   │   ├── notifications.tsx
│   │   ├── wallet.tsx
│   │   └── profile.tsx
│   └── (owner)/
│       ├── _layout.tsx            # tabs: Dashboard, Bookings, Facilities
│       ├── dashboard.tsx
│       ├── owner-bookings.tsx
│       ├── analytics.tsx
│       ├── facilities/index.tsx
│       ├── facilities/create.tsx
│       ├── facilities/[id].tsx
│       └── manage-court/[id].tsx  # hours, prices, blocks, QR
└── src/
    ├── components/
    │   ├── ui/                    # Button.tsx, Input.tsx, Card.tsx, Badge.tsx
    │   ├── CourtCard.tsx
    │   ├── SlotGrid.tsx
    │   ├── GameCard.tsx
    │   ├── GameStatusBadge.tsx
    │   ├── ReliabilityBadge.tsx
    │   ├── DirectionsButton.tsx
    │   └── QrScanner.tsx
    ├── hooks/
    │   ├── useCourts.ts
    │   ├── useBookings.ts
    │   ├── useGames.ts
    │   ├── useLocation.ts
    │   └── useRealtime.ts
    ├── lib/
    │   ├── api.ts                 # fetch wrapper that adds the token
    │   ├── supabase.ts            # login, uploads and live updates only
    │   ├── queryClient.ts
    │   ├── notifications.ts
    │   └── format.ts              # rupees, dates and distances
    └── providers/AuthProvider.tsx
```

The `android` folder is generated by `npx expo prebuild`. Never edit it by hand or commit it.

## 12. CI pipeline

CI only checks the code for now. Nothing is deployed automatically.

1. Push a branch or open a pull request.
2. Install the exact versions from the lockfile.
3. Build `shared`, then run lint and type checks.
4. Check Expo library versions with `expo-doctor`.
5. Run migrations on a throwaway PostGIS database.
6. Run unit and API tests, including the double-booking test.
7. Merge to `main` only if everything passes.

Save this as `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    services:
      postgres:
        image: postgis/postgis:16-3.4
        env:
          POSTGRES_PASSWORD: test
        ports: ["5432:5432"]
        options: >-
          --health-cmd pg_isready
          --health-interval 5s
          --health-retries 10
    env:
      DATABASE_URL: postgres://postgres:test@localhost:5432/postgres
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter @court-app/shared build
      - run: pnpm -r lint
      - run: pnpm -r typecheck
      - run: npx expo-doctor
        working-directory: mobile
      - run: pnpm --filter api db:migrate
      - run: pnpm -r test
```

### Before the first run

- Add `lint`, `typecheck` and `test` scripts to each package, `build` to `shared`, and `db:migrate` to `api`.
- Name the API package `api` in its `package.json`.
- Replace Supabase login, live updates and Firebase with fakes in tests. CI has only PostgreSQL.
- Don’t link tables to Supabase’s `auth.users`, because that table does not exist in CI.
- Protect `main` in GitHub, so failed checks block merging.

### CD, added later

Deploy by hand once first, around the end of phase 1. Then automate these steps after a merge to `main`:

1. Run migrations on hosted Supabase.
2. Trigger a Render deploy, with Render’s own auto-deploy turned off.
3. Check `/v1/health` before the new version goes live.
4. Build the APK with Gradle and save it as a download.

## 13. Testing

The most important test sends many bookings for one slot and checks that exactly one succeeds.

| Test | Proves | Pass condition |
| --- | --- | --- |
| `double-booking.e2e-spec.ts` | BKG-2 | 1 success, all others get 409 |
| `rescue-accept.e2e-spec.ts` | RES-3 | Two accepts at once fill one spot, and only one player pays |
| `ownership.e2e-spec.ts` | NFR-6 | An owner gets 403 on another owner’s court |
| `refunds.e2e-spec.ts` | BKG-4 | Correct refund on each side of 6 hours and 2 hours |
| `game-status.spec.ts` | RES-1 | Every row of the status table in 4.2 |
| `reliability.spec.ts` | REL-2 | Early leaving is ignored, late leaving counts as missed |
| `team-balancer.spec.ts` | GAM-7 | Finds the known best split |
| `normal-load.js` (k6) | NFR-1 to NFR-3 | 100 requests per second for 5 minutes, within limits |
| `booking-rush.js` (k6) | NFR-4 | 500 users, one slot, one success |

Run k6 only against the local API. Load testing free hosts burns their limits and can get the project suspended.

Report the measured result, such as “sustained X requests per second with zero double bookings”. Do not claim 10,000 live users.

## 14. Local setup

Install Node.js LTS, Git, JDK 17, Android Studio and Docker Desktop. Use a short path such as `C:\dev\court-app`, outside OneDrive.

### Daily commands

Run these from the repository root in PowerShell:

```powershell
npx supabase start                  # database, login, storage, live updates
pnpm --filter api db:migrate
pnpm --filter api start:dev         # API on port 3000
```

In a second window, with the phone connected by USB:

```powershell
adb reverse tcp:3000 tcp:3000       # phone reaches the API
adb reverse tcp:54321 tcp:54321     # phone reaches Supabase
cd mobile
npx expo run:android
```

### Build an APK

```powershell
cd mobile
npx expo prebuild --platform android
cd android
.\gradlew assembleRelease
```

The file appears in `mobile\android\app\build\outputs\apk\release\app-release.apk`. It is signed with a debug key, which is fine for demos but not for the Play Store.

Android release builds block plain `http://` addresses by default. Test shared APKs against an `https://` API, or allow plain HTTP through `expo-build-properties` for local demos only.

### Environment variables

| Variable | Used by | Secret |
| --- | --- | --- |
| `DATABASE_URL` | API | Yes |
| `SUPABASE_URL` | API | No |
| `SUPABASE_SERVICE_ROLE_KEY` | API | Yes |
| `INTERNAL_TICK_SECRET` | API and cron | Yes |
| `FIREBASE_SERVICE_ACCOUNT` | API | Yes |
| `EXPO_PUBLIC_API_URL` | App | No |
| `EXPO_PUBLIC_SUPABASE_URL` | App | No |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | App | No |

Anything starting with `EXPO_PUBLIC_` is visible inside the APK. Never put a secret there.

### Dependency rules

- Install app libraries with `npx expo install`, never with `--force` or `--legacy-peer-deps`.
- Stay on one Expo SDK for the whole project.
- Add one native library at a time, then build and commit.
- If NativeWind causes trouble for more than 2 hours, switch to `StyleSheet`.
- When a build breaks, run these inside `mobile`, in order: `npx expo-doctor`, `npx expo install --fix`, `npx expo start --clear`, `npx expo prebuild --clean --platform android`.

## 15. Build plan and open decisions

Finish each phase before starting the next. The suggested target for phase 1 is Jan 31, 2027.

| Phase | Build | Done when |
| --- | --- | --- |
| 0. Risk test | Near-empty app with styling, location, QR scan, Get Directions and a test notification | A release APK runs on an Android device |
| 1. Booking | Accounts, courts, booking, wallet, owner tools | The double-booking test passes, and an owner can list a court that a player books |
| 2. Games | Games, cost splitting, check-in, reliability, Game Rescue, push, live updates | A player leaves a full game and a replacement fills the spot without manual help |
| 3. Extras | Team balancer, reviews, waitlist, discounts, fair meeting point, in-app map, full analytics | Every requirement in section 3 works |
| 4. Release | Load tests, deployment, CD and polish | NFR-1 to NFR-4 pass, and the hosted demo works |

### Risks

| Risk | Plan |
| --- | --- |
| Library conflicts in React Native | Phase 0 test, plus the dependency rules in section 14 |
| Large scope for one developer | Fixed phase order; booking works before anything else starts |
| Too few users to show Game Rescue | Seed sample players, and say so in the demo |
| Free hosts sleep or pause | Wake and check every service a few days before a review |
| Deployment surprises | First manual deploy at the end of phase 1 |

### Open decisions

- [ ] Choose the app name
- [ ] Set the final deadline
- [ ] Confirm the refund windows: 6 hours and 2 hours
- [ ] Confirm the approval expiry: 30 minutes
- [ ] Confirm the rescue numbers: 3 hours, 2 hours, 5 km, 3 invites and 10 minutes
- [ ] Confirm the check-in window and the 200 metre limit
- [ ] Decide whether the host should fund a leaving player’s refund when no replacement joins
