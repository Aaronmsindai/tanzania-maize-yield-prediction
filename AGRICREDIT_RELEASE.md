# AgriCredit Pro release preparation

This document prepares web, Android, and iOS release work. It does not authorise deployment, store submission, or hosted database migration.

## Current readiness

- Implementation branch: `cursor/agricredit-pro-implementation-23f3`.
- Migrations `001`–`028` apply on a fresh local PostgreSQL database and as an upgrade from `024`.
- SQL tests `001`–`014` passed against that local database.
- Hosted Supabase has not been contacted.
- The web development server can render public pages without Supabase configuration. Sign-in and protected workflows cannot run until public Supabase keys are provided.
- No production deploy, payment activation, or store submission has been made.

## Web deployment configuration

1. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
2. Keep service-role keys off the web client.
3. Build with `npm run build` in `frontend/`.
4. Apply forward migrations only after explicit approval, and never to production without that approval.
5. Do not deploy until the owner approves.

## Mobile build configuration

- Shared Expo codebase: `mobile/`
- Android package: `com.agricreditpro.mobile`
- iOS bundle identifier: `com.agricreditpro.mobile`
- Environment: `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- The mobile app uses the same Supabase backend as the web app.
- Offline field captures remain on the device until `record_field_capture` accepts them.

Production Android and iOS builds require Expo/EAS credentials and owner approval.

## Payment configuration

- Provider mode in migration `025` is `UNCONFIGURED`.
- `POST /api/billing/webhook` returns HTTP 503 and does not mark any payment successful.
- Do not invent provider credentials.
- Subscription payments stay separate from loan repayments.

## Remaining release steps

1. Connect a non-production Supabase project and apply approved migrations.
2. Verify farmer registration, invitation consent, loan review, disbursement, and repayment in the browser.
3. Test the Expo app on Android, then confirm iOS compatibility.
4. Configure billing only after a real provider and webhook secret exist.
5. Obtain explicit approval before production migration, deploy, live payments, or store publication.
