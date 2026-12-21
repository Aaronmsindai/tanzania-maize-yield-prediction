# AgriCredit Pro development status

Last updated: 21 December 2026, 19:20 Asia/Shanghai

## Branch

- Implementation branch: `cursor/agricredit-pro-implementation-23f3`
- Started from `feature/agricredit-pro-completion` at `4f8ccdb9e7f89ab1c4d247884e15ee352ed925fb`
- `main` was not modified
- Hosted production Supabase was not contacted
- The separate testing project AgriCredit Pro Testing is not connected. No testing URL or publishable key is available in this environment.

## Implemented

- Forward migration `025` keeps `farmer_organisation_links` as the authoritative farmer-lender relationship.
- Farmers can list, approve, reject, update, and revoke lender invitations after signing in.
- Organisation subscription rows stay limited to organisation administrators and platform administrators.
- Migrations `026`–`036` add farmer farms, consent-gated lender reads, farmer loan applications, documents, credit intelligence, offline sync, field officers, staff invitations, notification preferences, and review rules.
- Migration `037` adds organisation profile updates and unconfigured delivery channels.
- Migration `038` keeps `payment_webhook_events` and drops the duplicate webhook table.
- Migration `000` creates the lending tables required before migration `001`, so an empty project can start the chain.
- The web farmer pages share navigation across profile, farms, applications, documents, links, loans, passport, notifications, activity, and account security.
- Lender module pages link to authorised farms, repayments, documents, and risk monitoring.
- The mobile app can authorise an approved loan for an organisation administrator or loan manager, reject a staff invitation, save a field visit online or queue it, and review a crop-cycle conflict.
- A yield estimate remains an underwriting note. It is not a repayment probability.

## Verification

- Empty local install through migration `038`: succeeded.
- SQL tests `001`–`025` on that fresh install: 338 passed.
- Frontend unit tests: 91 passed. TypeScript, lint, and production build passed.
- Mobile TypeScript, Expo Doctor, and offline tests: passed.
- Android `assembleRelease` and `bundleRelease` succeeded. The APK is signed with `CN=Android Debug`. No device test was run.
- Public landing, login, and registration pages rendered. `/farmer` and `/workspace` redirect to login while public configuration is missing.
- `POST /api/billing/webhook` returned HTTP 503 `UNCONFIGURED`.
- Authenticated web, Android device, and iOS workflows were not run.

## Still incomplete

- Live registration, consent, loan, document, and billing workflows need the testing Supabase project URL and a publishable or anon key.
- Payment provider verification is not connected.
- Hosted migrations `025`–`038` were not applied.
- Android device testing, iOS builds, store signing, and remote push remain outstanding.
- Email delivery for staff invitations is not configured.
- Weather, climate, and external agricultural feeds remain unconfigured.

## Required before production

1. Provide the AgriCredit Pro Testing URL and publishable or anon key. Do not put a service-role key in the web or mobile app.
2. Approve `docs/AGRICREDIT_MIGRATION_PLAN.md` before applying the chain from `000` through `038` to that testing project only.
3. Complete `docs/AGRICREDIT_UAT_CHECKLIST.md` on web, Android, and iOS.
4. Configure a payment provider only after a provider is chosen.
5. Approve any production deploy or store submission separately.
