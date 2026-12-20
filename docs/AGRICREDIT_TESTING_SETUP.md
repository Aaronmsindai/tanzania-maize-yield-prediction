# AgriCredit Pro Testing setup

These steps prepare AgriCredit Pro Testing. They do not apply hosted migrations and they do not use the original Supabase project.

## Current blocker

The testing project's public URL and publishable or anon key are not available in this development environment. Do not invent those values. Do not paste them into chat.

## Web

1. Open the AgriCredit Pro Testing project. Do not open the original hosted project.
2. Copy the project URL and the publishable key. If the project only issues an anon key, use that instead.
3. Create `frontend/.env.local` from `frontend/.env.example`.
4. Set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`
5. Do not add a service-role key, database password, or webhook secret to this file.
6. Restart the web app after the file is saved.

`frontend/.env.local` is gitignored.

## Mobile

1. Use the same AgriCredit Pro Testing project as the web app.
2. Create `mobile/.env` from `mobile/.env.example`.
3. Set:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
4. Do not add a service-role key.
5. Add these redirect URLs in the testing project:
   - the web origin plus `/auth/callback`
   - `agricreditpro://reset-password`

`mobile/.env` is gitignored.

## After configuration

Authenticated testing can start only after the public values are present. Hosted migrations `025`–`038` still require separate approval of `docs/AGRICREDIT_MIGRATION_PLAN.md`. After an approved apply, run `supabase/verify/hosted_testing_after_038.sql` on AgriCredit Pro Testing only.

## What not to configure yet

- Production Supabase values
- Payment provider secrets
- Email, SMS, or push credentials
- Android release keystore passwords
- Apple signing credentials
