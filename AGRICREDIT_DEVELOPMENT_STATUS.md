# AgriCredit Pro development status

Last updated: 20 December 2026, 22:15 Asia/Shanghai

## Branch

- Implementation branch: `cursor/agricredit-pro-implementation-23f3`
- Started from `feature/agricredit-pro-completion` at `4f8ccdb9e7f89ab1c4d247884e15ee352ed925fb`
- `main` was not modified
- Hosted production Supabase was not contacted
- The separate testing project AgriCredit Pro Testing is not connected. No testing URL or publishable key is available in this environment.
- Changes in this session are local until GitHub push is authorised.

## Implemented

- Forward migration `025` keeps `farmer_organisation_links` as the authoritative farmer-lender relationship and maintains `farmers.farmer_account_id` only from consent functions.
- Unbound invitation tokens cannot be approved. Approval requires the invitation to be bound to the signed-in farmer. An active link cannot be rebound to a different organisation farmer record.
- Consent events are recorded. Farmers can list invitations issued to their account and approve or reject them without typing a token.
- Organisation subscription rows are limited to organisation administrators and platform administrators. Other members read entitlements through `get_my_organisation_entitlements`.
- Plan currency, billing interval, annual amount, and trial days are configurable. Existing seeded plan amounts were left unchanged. Payment provider configuration stays `UNCONFIGURED`.
- Forward migration `026` casts farmer portal money and application dates to the declared return types.
- Forward migration `027` adds farmer-owned farms and crop records, consent-gated lender farm reads, idempotent field captures, and a public plan catalogue.
- Public landing page at `/`. The lender workspace is at `/workspace`.
- Organisation billing shows entitlements to members and invoices only to administrators.
- Platform billing can create a subscription invoice. Payment webhooks return HTTP 503 until a provider secret exists. No payment is marked successful.
- Migration `028` lets a linked farmer submit a loan application. The server calculates net income, interest, repayment, and coverage, and does not store a yield probability.
- Organisation administrators can select a plan, request an open invoice, and cancel the subscription. Requesting an invoice does not mark it paid.
- Suspended or cancelled subscriptions redirect lender pages to billing. Farmer accounts are not gated by a lender subscription.
- Lenders can open authorised farm records only when the farmer granted farm-details consent.
- Migration `029` adds private application-document metadata, farmer and lender document functions, and yield-assessment storage. Farmers cannot read yield assessments.
- The original `rf_credit_risk_model_v2.pkl` is still absent. The web app uses a forest retrained from `sample_data.csv`. On a stratified holdout of that sample, accuracy is 60.0% and ROC AUC is 0.558. Five-fold stratified cross-validation accuracy is 61.6% (±6.9%) and ROC AUC is 0.589. A majority-class baseline on the holdout split scored 70.0% accuracy. Those figures are experimental. The probability is a high-yield class estimate, not a repayment probability, and it does not approve a loan.
- Portfolio stress testing is available at `/stress-test`. Seasonal repayment alignment is available at `/seasonal`. External farmer data import is available at `/integrations`. Agricultural portfolio monitoring is available at `/monitoring`.
- English and Kiswahili can be switched without leaving the page. Farmer farm, apply, profile, and activity forms use translation keys. Currency formatting uses TZS.
- Migrations `030` and `031` add credit-intelligence tables, organisation isolation, consent-gated crop-cycle reads, import history and monitoring snapshots.
- Migration `032` adds idempotent farm and crop capture functions and a conflict-aware crop-cycle save.
- Migration `033` lets a farmer update their own farm and harvest records, adds the `FIELD_OFFICER` role, and prevents auditors from recording field captures. Field officers can register farmers and create invitations. They cannot review applications, record repayments, or view invoices.
- Migration `034` stores farmer-reported production-cost breakdowns, lets a farmer application name the farmer's own farm and crop, and notifies the linked farmer when an application is submitted or its status changes. Review comments stay out of those notices.
- Migration `035` adds staff invitations that require the invitee's own sign-in, idempotent offline farmer registration, farmer and organisation activity history, repayment reminders, organisation notifications, and an unconfigured weather, climate, and agricultural-source catalogue. No weather observations were invented.
- Signed-in users can change their password at `/account/security`. Invited staff accept membership at `/account/staff-invitation`.
- The Expo app covers farmer registration, sign-in, password reset, profile, farms, GPS, crop cycles, harvest and cost recording, loan applications, consent-scoped lender invitations, documents, notifications, staff-invitation acceptance, and lender review, portfolio, repayment, team and administrator billing views. Offline captures are stored per signed-in user. Signing out hides that queue from the next user and does not delete the previous user's unsynced records.

## Verification

- Fresh local install of bootstrap plus migrations `001`–`036`: succeeded.
- SQL tests `001`–`022` on the local test database and on the fresh local install: 313 tests passed.
- Migration `036` applied on the local upgrade database. Tests `016`–`022` passed there: 76 tests.
- Frontend unit tests: 85 passed.
- Frontend TypeScript, lint, and production build: passed.
- Mobile TypeScript and Expo Doctor: passed.
- Offline queue owner-key test: 1 passed.
- Android `assembleRelease` and `bundleRelease` succeeded. The APK is signed with `CN=Android Debug`. The rebuilt bundle contains notification mark-read and consent-update calls. No emulator or device was attached.
- Public landing, login, and farmer registration pages rendered. `/farmer/links`, `/farmer/notifications`, `/notifications`, and `/intelligence` redirect to login while Supabase public configuration is missing.
- Authenticated browser workflows were not executed. No Supabase project credentials are available in this environment.
- Mobile app was typechecked. It was not run on an Android emulator, iOS simulator, or physical device.
- Document file bytes were not uploaded, because hosted storage is not configured here.
- No iOS build was produced because this environment has no Xcode.

## Still incomplete

- Live registration, consent, loan, document, farm-update, staff-invitation, and billing workflows need the testing Supabase project URL and a publishable or anon key, provided through a secure environment rather than chat.
- Payment provider verification is not connected.
- The original pickled yield model is still missing. The retrained sample model remains weaker than a majority-class baseline and must stay an underwriting note.
- Organisation renewal still depends on a verified payment recorded by a platform administrator.
- The Android APK was not installed or exercised on a device or emulator.
- No iOS development or release build was produced.
- Hosted migrations `025`–`036` were not applied.
- Store signing keys, an Apple Developer account, and a Google Play account are not configured.
- Remote push notifications are not configured. In-app notices and local repayment reminder records exist.
- Email delivery for staff invitations is not configured. The administrator receives a one-time token to share through a secure channel.
- Some older lender screens, crop names, uploaded column headers and calculated decision reasons remain in English after a language switch.
- Weather, climate, and external agricultural feeds remain unconfigured.
- No published private preview URL exists. Publishing was not approved.

## Required before production

1. Provide the AgriCredit Pro Testing URL and publishable or anon key. Do not put a service-role key in the web or mobile app.
2. Approve the exact migration plan in `docs/AGRICREDIT_MIGRATION_PLAN.md` before applying migrations `025`–`036` to that testing project only. Do not apply them to the original hosted project.
3. Configure a payment provider secret before enabling webhooks.
4. Re-run authenticated end-to-end workflows against the testing database.
5. Approve any production deploy or store submission separately.
