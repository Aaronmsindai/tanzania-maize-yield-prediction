# AgriCredit Pro Testing setup

These steps prepare AgriCredit Pro Testing. They do not apply hosted migrations and they do not use the original Supabase project.

## Current blocker

The testing project URL is `https://uxpvfhfnirnkgnixvvam.supabase.co`. A request without an API key returned HTTP 401. The publishable or anon key is still not available in this development environment. Do not invent that value. Do not paste it into chat.

## Web

1. Open the AgriCredit Pro Testing project. Do not open the original hosted project.
2. Copy the project URL and the publishable key. If the project only issues an anon key, use that instead.
3. Create `frontend/.env.local` from `frontend/.env.example`.
4. Set:
   - `NEXT_PUBLIC_SUPABASE_URL=https://uxpvfhfnirnkgnixvvam.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`
5. Do not add a service-role key, database password, or webhook secret to this file.
6. Restart the web app after the file is saved.

`frontend/.env.local` is gitignored.

## Mobile

1. Use the same AgriCredit Pro Testing project as the web app.
2. Create `mobile/.env` from `mobile/.env.example`.
3. Set:
   - `EXPO_PUBLIC_SUPABASE_URL=https://uxpvfhfnirnkgnixvvam.supabase.co`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
4. Do not add a service-role key.
5. Add these redirect URLs in the testing project:
   - the web origin plus `/auth/callback`
   - `agricreditpro://reset-password`
   - `agricreditpro://`

`mobile/.env` is gitignored.

## After configuration

Authenticated testing can start only after the public values are present. An empty testing project also needs the approved migration chain, starting with `20261217000000_base_lending_tables.sql`. Confirm the empty state with `supabase/verify/hosted_testing_empty_project.sql`. Hosted apply still requires separate approval of `docs/AGRICREDIT_MIGRATION_PLAN.md`. After an approved apply, run `supabase/verify/hosted_testing_after_039.sql` on AgriCredit Pro Testing only.

## What not to configure yet

- Production Supabase values
- Payment provider secrets
- Email, SMS, or push credentials
- Android release keystore passwords
- Apple signing credentials
