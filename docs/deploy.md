# First manual deploy

Phase 1, part 11, tasks 7 and 8. The goal is to learn what breaks, not to run production. The hosts are the ones in SRS section 6: hosted Supabase for the database, login and photos, and Render for the API. Both free, demo only. Daily work still uses the local API.

**Status:** run once on 1 Jan 2027. Steps 1 to 6 worked, with the fixes listed under "What broke" at the end. On the release APK, an owner registered a facility and a court and set hours and a price, the facility was set to `verified`, and a player topped up the wallet and booked a slot. Not checked on the hosted project: the court photo upload, and owner cancel with refund.

## Before you start

- A free Supabase account and a free Render account. Check each pricing page when you sign up, since the SRS limits were checked on 17 December 2026. Neither should ask for a payment card for the free tier. If one does, stop and decide before going on.
- The repository on GitHub, so Render can build it.
- Keep every key out of Git. Hosted values go in a file named `.env.deploy` (already ignored) or straight into the Render dashboard. Never in `.env`, which the local API and the tests read.

## 1. Supabase project

1. Create a project. Pick the region nearest to you (Mumbai, `ap-south-1`, if it is offered).
2. Save the database password somewhere safe. Supabase will not show it again.
3. **Database > Extensions:** `pg_cron` and `pg_net` are needed for step 4. PostGIS and `btree_gist` are created by the first migration.
4. **Storage:** create one bucket by hand: name `court-images`, public, 5 MB limit, allowed types `image/jpeg`, `image/png`, `image/webp`. Court photos and profile photos both use it. Nobody can write to it directly, because uploads go through signed links that only the API creates.
5. **Project Settings > API:** note the project URL, the `anon` key and the `service_role` key. The `service_role` key is secret.
6. **Connect:** copy the **Session pooler** connection string (port 5432). Use it for both the migration and Render. The direct connection is IPv6 only on the free plan and may not work from a Windows laptop. Do not use the transaction pooler (port 6543), because the API's database driver uses prepared statements.

## 2. Run the migrations against it

Put the hosted values in `.env.deploy`:

```
DATABASE_URL=<session pooler string, with the password filled in>
SUPABASE_URL=<project URL>
SUPABASE_SERVICE_ROLE_KEY=<service_role key>
INTERNAL_TICK_SECRET=<a new random string of 16 or more characters>
```

Then run the migration with those values set for this one command, so the local `.env` is not touched. A variable that is already set wins over the file in `.env`.

```powershell
Get-Content .env.deploy | ForEach-Object { if ($_ -match '^([A-Z_]+)=(.*)$') { Set-Item "env:$($Matches[1])" $Matches[2] } }
pnpm --filter api db:migrate
```

Open a new terminal afterwards, so the hosted values do not stay in your session. Expected: `Migrations applied`. Then check in the Supabase table editor that the 11 tables exist and that each shows Row Level Security on.

Do not run `db:seed` against the hosted project unless you want the sample courts in the demo. If you do, say so in the demo, as the SRS risks table says.

## 3. Render service

1. **New > Blueprint**, pick the repository. Render reads `render.yaml`.
2. Fill in the four secret values when asked: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `INTERNAL_TICK_SECRET`. Use the same values as `.env.deploy`.
3. Deploy. The build runs `pnpm install`, builds `shared`, then builds `api`. The service starts with `node api/dist/main.js`, because `pnpm --filter api start` expects a `.env` file that does not exist on Render. Render sets `PORT` itself.
4. Open `https://<service>.onrender.com/v1/health`. Expected: `{"status":"ok"}`. The first request after a sleep can take about a minute.

Auto-deploy is off on purpose (SRS section 12). Use **Manual Deploy** until CD exists.

## 4. Keep it awake, and run the expiry job

Render's free service sleeps after 15 minutes without traffic. A Supabase Cron job calls the tick endpoint every minute, which keeps it awake and also expires booking requests nobody answered. Run this in the Supabase SQL editor, after enabling `pg_cron` and `pg_net`. Replace the two placeholders. The secret goes into Supabase Vault so it is not in the job text.

```sql
select vault.create_secret('<INTERNAL_TICK_SECRET>', 'rally_tick_secret');

select cron.schedule(
  'rally-tick',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://<service>.onrender.com/v1/internal/tick',
    headers := jsonb_build_object(
      'x-internal-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'rally_tick_secret')
    )
  );
  $$
);
```

Check it: `select * from net._http_response order by created desc limit 5;` should show status 200. To stop it: `select cron.unschedule('rally-tick');`.

## 5. Check the API from outside

| Check | Expected |
| --- | --- |
| `GET /v1/health` | 200 `{"status":"ok"}` |
| `POST /v1/internal/tick` without the header | 401 |
| `POST /v1/internal/tick` with `x-internal-secret` | 200 |
| `GET /v1/courts?lat=13.08&lng=80.27` with no login | 401 |
| `GET https://<project>.supabase.co/rest/v1/profiles` with the anon or publishable key | `[]`, or 401 `permission denied for table profiles` when "Grant API access to new tables automatically" is off. Either way no rows come back |

Run no k6 test against the hosted API. The rush and load tests are for the local API only.

## 6. Release APK pointing at it (task 8)

1. Build with the hosted values, not the local ones. In `mobile/.env` or the shell, set `EXPO_PUBLIC_API_URL=https://<service>.onrender.com`, `EXPO_PUBLIC_SUPABASE_URL=<project URL>` and `EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>`. These end up inside the APK, so only the anon key, never the `service_role` key.
2. `npx expo prebuild --platform android`, then `cd android` and `.\gradlew assembleRelease`. The APK is `mobile\android\app\build\outputs\apk\release\app-release.apk`.
3. `usesCleartextTraffic: true` in `mobile/app.config.ts` is marked Phase 0 only. A local debug build still needs it, because the phone reaches the local API over plain HTTP through `adb reverse`. So make it depend on the build: on only when the API URL starts with `http://`. A release APK pointing at the HTTPS API then refuses plain HTTP.
4. Install it and run the Phase 1 gate on the release APK: an owner lists a court, you set the facility to `verified` in the hosted Supabase dashboard, and a player books it.

## Things to watch

- The Render free service wakes slowly. The app's first request after a sleep can time out, so check that the app shows its retry state instead of a blank screen.
- Supabase pauses a free project after a week without activity. Open it a few days before any review.
- Token checks need the project's JWT signing keys. The API fetches the public keys from `<project URL>/auth/v1/.well-known/jwks.json`. If every request returns 401 on the hosted project, look there first.
- Local email confirmation is off. On a hosted project it may be on, so a new account might need confirming before it can sign in. Check **Authentication > Providers > Email**, and turn "Confirm email" off for the demo.
- Rotate the `service_role` key and `INTERNAL_TICK_SECRET` if either ever appears in a log, a chat or a commit.

## What broke

- The migration failed with `must be owner of table spatial_ref_sys`. Supabase's "Enable RLS on new tables automatically" option installs an event trigger (`ensure_rls`) that tries to enable RLS on PostGIS's own table. Fix: run `alter event trigger ensure_rls disable;` before the migration and `enable` it again afterwards. Or leave that option off when creating the project.
- The dashboard shows new-format keys (`sb_publishable_...`, `sb_secret_...`) first. The API sends `SUPABASE_SERVICE_ROLE_KEY` as a Bearer token to Storage, which assumes a JWT, so the legacy `service_role` key (under **API Keys > Legacy anon, service_role API keys**) was used. The app worked with the publishable key as `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- New accounts could not sign in: "Confirm email" was on for the hosted project. Turning it off does not confirm accounts that already exist, so delete them or confirm them in **Authentication > Users**.
- Supabase rejected `example.com` addresses as invalid on sign-up. Use a real domain for test accounts.
- The REST check on `profiles` returned a permission error and not `[]`, because the project was created with "Grant API access to new tables automatically" off. No rows are exposed either way.
- Approving a facility uses `verification_status` (`pending`, `verified`, `rejected`), not `status`: `update facilities set verification_status = 'verified' where verification_status = 'pending';`.
- The screen was covered by the keyboard on Android (edge to edge, so `adjustResize` does nothing). Fixed in `Screen.tsx` with a `KeyboardAvoidingView`.
- `expo prebuild` printed `EBUSY: resource busy or locked` when removing the `android` folder. The build still worked. If the cleartext setting looks stale, stop Gradle (`.\gradlew --stop`) and prebuild with `--clean`.