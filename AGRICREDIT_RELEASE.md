# AgriCredit Pro release preparation

This document prepares web, Android, and iOS release work. It does not authorise deployment, store submission, or hosted database migration.

## Current readiness

- Implementation branch: `cursor/agricredit-pro-implementation-23f3`.
- Migrations `001`–`036` apply on a fresh local PostgreSQL database.
- SQL tests `001`–`022` are the local database checks.
- Hosted production Supabase has not been contacted.
- The separate testing project AgriCredit Pro Testing is not connected in this environment. Authenticated workflows cannot be verified until its public URL and publishable or anon key are provided through a secure environment, not chat.
- The web development server can render public pages without Supabase configuration. Sign-in and protected workflows cannot run until those public keys are provided.
- No production deploy, payment activation, or store submission has been made.

## Environment variables

Web:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- Optional: `NEXT_PUBLIC_DEFAULT_LOCALE` (`en` or `sw`)

Mobile:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

Keep service-role keys, database passwords, and webhook secrets off the web and mobile clients. Testing and production projects must use different values.

## Database migrations

Apply forward migrations only to the testing project after the testing project is confirmed. Do not apply them to the original hosted project.

Local order:

1. `supabase/bootstrap/local_auth_stub.sql`
2. `supabase/bootstrap/base_lending_schema.sql`
3. Every file in `supabase/migrations/` in filename order, currently through `20261220000036_preferences_roles_rules_and_consent.sql`

Migration `033` lets a farmer update their own farm and harvest records, adds the `FIELD_OFFICER` role, and stops auditors from recording field captures. Migration `034` stores production-cost breakdowns and farmer application notices. Migration `035` adds staff invitations, idempotent farmer registration, activity history, repayment reminders, and unconfigured agricultural context sources.

Hosted apply of `025`–`036` requires approval of `docs/AGRICREDIT_MIGRATION_PLAN.md`.

Android release signing reads `AGRICREDIT_RELEASE_STORE_FILE`, `AGRICREDIT_RELEASE_STORE_PASSWORD`, `AGRICREDIT_RELEASE_KEY_ALIAS`, and `AGRICREDIT_RELEASE_KEY_PASSWORD`. Those values are not stored in the repository. Without them, a local release build stays on the debug certificate.

## Web deployment configuration

1. Set the web public Supabase variables for the intended environment.
2. Build with `npm run build` in `frontend/`.
3. Confirm authentication redirect URLs on the matching Supabase project.
4. Do not deploy until the owner approves.

## Mobile build configuration

- Shared Expo codebase: `mobile/`
- Android package: `com.agricreditpro.mobile`
- iOS bundle identifier: `com.agricreditpro.mobile`
- The mobile app uses the same Supabase backend as the web app.
- Offline captures are stored per signed-in user and remain on the device until the server accepts them.
- A locally built Android APK signed with the Android debug certificate is not a production-signed release.

Production Android signing, Google Play upload, iOS archives, and TestFlight require owner credentials and explicit approval. This Linux environment cannot produce an iOS build.

## Payment configuration

- Provider mode remains `UNCONFIGURED` until a provider is selected.
- `POST /api/billing/webhook` returns HTTP 503 and does not mark any payment successful.
- Do not invent provider credentials.
- Subscription payments stay separate from loan disbursements and loan repayments.
- Do not activate live payments without approval.

## Remaining release steps

1. Provide the testing Supabase URL and publishable or anon key through the secure environment.
2. Apply migrations `025`–`036` to that testing project only after the migration plan is approved.
3. Verify farmer registration, invitation consent, farm updates, loan review, disbursement, and repayment against the testing project.
4. Test the Expo app on an Android device or emulator, then confirm iOS on macOS with Xcode.
5. Configure billing only after a real provider and webhook secret exist.
6. Obtain explicit approval before production migration, deploy, live payments, or store publication.
