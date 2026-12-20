# AgriCredit Pro development status

Last updated: 20 December 2026, 15:05 Asia/Shanghai

## Constraints observed

- Existing Next.js, Supabase and Expo architecture preserved.
- Existing uncommitted work preserved.
- Migrations prepared and left unapplied.
- Hosted Supabase not contacted.
- No database reset, commit, push or deploy.
- A local PostgreSQL process was detected, but it was not modified.

## Assessment

The web platform already contains organisation routing, farmer accounts, linking, billing, portal and intelligence foundations. The unfinished commercial-readiness work was security and financial correctness, plus a mobile app that previously stopped at sign-in.

## Corrections completed

- Added forward-only migration `20261220000024_commercial_readiness_corrections.sql`.
- Invitation decisions now reject NULL, empty and invalid values.
- Expired invitations persist `EXPIRED` and return that result instead of rolling back.
- Consent scopes are validated before invitation or link state changes.
- A later narrower approval revokes omitted scopes.
- Link revocation disables all active consents and writes an audit event.
- Phone matching still cannot create an active link.
- Targeted invitations cannot be approved by a different farmer account.
- Credit Passport aggregation now counts loans by ID and groups by organisation ID.
- `LOAN_DETAILS` is required before financial loan fields are returned.
- Application status is returned separately from loan amounts.
- Subscription payments must exactly match an open invoice.
- Zero-value Starter invoices are settled without a positive payment.
- Monthly renewal preserves unused time and a 7-day grace period.
- Staff-seat limits are enforced during membership approval.
- Farmer updates are validated and audited.
- New loan applications require a verified active farmer record.
- Risk assessments validate score, recommendation, factors, organisation and application ownership.

## Files changed in this pass

- `supabase/migrations/20261220000024_commercial_readiness_corrections.sql`
- `supabase/tests/007_account_routing_and_platform_admin_isolation.test.sql`
- `supabase/tests/010_commercial_readiness.test.sql`
- `supabase/tests/011_farmer_linking_and_passport.test.sql`
- `frontend/src/lib/farmers/consent.ts`
- `frontend/src/lib/farmers/consent.test.ts`
- `frontend/src/lib/farmers/actions.ts`
- `frontend/src/lib/billing/payments.ts`
- `frontend/src/lib/billing/payments.test.ts`
- `frontend/src/lib/i18n/messages.ts`
- `frontend/src/lib/mobile/permissions.test.ts`
- `frontend/src/app/farmer/links/page.tsx`
- `frontend/src/app/farmer/loans/page.tsx`
- `frontend/src/app/farmer/passport/page.tsx`
- `frontend/src/app/(protected)/billing/page.tsx`
- `frontend/src/app/(protected)/intelligence/page.tsx`
- `frontend/src/app/(protected)/applications/page.tsx`
- `frontend/src/app/(platform)/platform/billing/page.tsx`
- `mobile/App.tsx`
- `mobile/app.json`
- `mobile/eas.json`
- `mobile/package.json`
- `mobile/package-lock.json`
- `mobile/src/lib/permissions.ts`
- `mobile/src/lib/offline-queue.ts`
- `AGRICREDIT_RELEASE.md`
- `AGRICREDIT_DEVELOPMENT_STATUS.md`

## Test results

- Frontend unit tests: 52 passed, 0 failed.
- Frontend TypeScript check: passed.
- Frontend lint: passed.
- Frontend production build: passed.
- Mobile TypeScript check: passed.
- SQL tests `001`–`011`: written, NOT RUN.
- Live browser and device verification: NOT RUN.

SQL tests were not run because migrations `014`–`024` remain unapplied and applying them was not authorised. A local PostgreSQL listener was present, but it was not used.

## Remaining risks and blockers

- Explicit approval is required before applying migrations `014`–`024`.
- Source-code readiness is not the same as database or live-environment verification.
- Mobile field visits can capture GPS and queue offline notes, but production device testing, durable multi-device sync and store builds still require owner credentials and approval.
- Google Play and App Store submission have not been started.
- The project is not production-ready until migrations are applied and SQL, browser and device tests are executed.

## Local verification after migration approval

1. Apply migrations `014` through `024` only after explicit approval.
2. Run SQL tests `001` through `011`.
3. In `frontend/`, run `npm test`, `npx tsc --noEmit`, `npm run lint` and `npm run build`.
4. In `mobile/`, run `npx tsc --noEmit` and test on Android and iOS devices.
