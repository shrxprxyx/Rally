# Court App

An Android app for booking sports courts and finding players. It makes sure the game actually happens by replacing players who drop out (Game Rescue).

Full requirements: [docs/Court App Software Requirements Specification.md](docs/Court%20App%20Software%20Requirements%20Specification.md)

## Layout

| Package | Purpose |
| --- | --- |
| `shared` | Types, Zod schemas and business-rule constants used by both app and API |
| `api` | NestJS API |
| `mobile` | React Native + Expo app |

Packages are created as their phase starts (spec section 15).

## Requirements

Node 22, pnpm, Git, JDK 17, Android SDK, Docker Desktop. Set `ANDROID_HOME` and `JAVA_HOME` (JDK 17).

## Setup

```powershell
pnpm install
cp .env.example .env    # then fill in the values
```

## Daily commands

Run from the repository root:

```powershell
npx supabase start                  # database, login, storage, live updates
pnpm --filter api db:migrate
pnpm --filter api start:dev         # API on port 3000
```

In a second window, with the phone connected by USB:

```powershell
adb reverse tcp:3000 tcp:3000
adb reverse tcp:54321 tcp:54321
cd mobile
npx expo run:android
```
