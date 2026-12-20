# AgriCredit Pro development status

Last updated: 20 December 2026, 20:02 Asia/Shanghai

## Branch

- Implementation branch: `cursor/agricredit-pro-implementation-23f3`
- Started from `feature/agricredit-pro-completion` at `4f8ccdb9e7f89ab1c4d247884e15ee352ed925fb`
- `main` was not modified
- Hosted Supabase was not contacted

## Implemented in this pass

- Forward migration `025` keeps `farmer_organisation_links` as the authoritative farmer-lender relationship and maintains `farmers.farmer_account_id` only from consent functions. Historical null pointers are not backfilled.
- Unbound invitation tokens cannot be approved. Approval requires the invitation to be bound to the signed-in farmer. An active link cannot be rebound to a different organisation farmer record.
- Consent events are recorded. Farmers can list invitations issued to their account and approve or reject them without typing a token.
- Organisation subscription rows are limited to organisation administrators and platform administrators. Other members read entitlements through `get_my_organisation_entitlements`.
- Plan currency, billing interval, annual amount, and trial days are configurable. Existing seeded plan amounts were left unchanged. Payment provider configuration stays `UNCONFIGURED`.
- Forward migration `026` casts farmer portal money and application dates to the declared return types. The previous functions failed when an authorised farmer opened loans, repayments, or the credit passport.
- Forward migration `027` adds farmer-owned farms and crop records, consent-gated lender farm reads, idempotent field captures, and a public plan catalogue.
- Public landing page at `/`. The lender workspace moved to `/workspace`.
- Organisation billing shows entitlements to members and invoices only to administrators.
- Platform billing can create a subscription invoice. Payment webhooks return HTTP 503 until a provider secret exists. No payment is marked successful.
- Intelligence page no longer presents a hardcoded coverage score as an assessment.
- Mobile membership lookup is filtered to the signed-in user. Offline captures stay queued until the server accepts them. A retry does not overwrite an accepted capture.
- Local bootstrap files allow a fresh PostgreSQL install without touching hosted Supabase.
- Migration `028` lets a linked farmer submit a loan application. The server calculates net income, interest, repayment, and coverage, and does not store a yield probability.
- Organisation administrators can select a plan, request an open invoice, and cancel the subscription. Requesting an invoice does not mark it paid.
- Suspended or cancelled subscriptions redirect lender pages to billing. Farmer accounts are not gated by a lender subscription.
- Lenders can open authorised farm records only when the farmer granted farm-details consent.
- Farmer invitation creation now shows the result on the page. The farmer still has to sign in and approve.
- The public landing page now uses a commercial agricultural-finance layout: navigation, hero illustration, farmer services, lender services, risk assessment, loan management, consent explanation, plan cards, and footer. Plan prices are shown only when the catalogue is connected.
- Migration `029` adds private application-document metadata, farmer and lender document functions, yield-assessment storage, and a public plan catalogue that includes configured seat and farmer-record limits. Farmers cannot read yield assessments. Recording a yield assessment does not write `prob_high_yield` on the application.
- The original `rf_credit_risk_model_v2.pkl` is still absent. The web app uses a forest retrained from `sample_data.csv` with the same features and settings as `app.py`. A separate holdout split of that sample scored 60.0% accuracy and ROC AUC 0.558. Those figures are not a production accuracy claim, and the probability is a high-yield class estimate, not a repayment probability.
- Lender and farmer pages can upload PDF or image documents to the private `application-documents` bucket when Supabase storage is configured.
- Billing shows catalogue amounts to organisation administrators when the catalogue function is available.
- The mobile farmer portal can submit a loan application to an approved lender link.
- Portfolio stress testing is available at `/stress-test`. A manager can select organisation applications or import CSV and Excel rows, map columns, review invalid amounts, compare coverage thresholds of 50%, 60%, 65%, 70%, 75%, 80% and a custom threshold, and compare normal, optimistic, drought, price, cost, default, delay, funding and adverse scenarios. Profit uses interest, assumed default, loss given default, recovery, funding cost and operating cost. The default probability must be entered. Yield-class probability is not used. Results are labelled illustrative and are not a guaranteed profit forecast. Saved simulations keep the assumptions, dataset reference, model version `stress-test-v1` and timestamp.
- Seasonal repayment alignment is available at `/seasonal` and is linked from applications, loans, repayments and farmer loan pages. The assessment compares repayment dates with expected harvest and sale dates, supports monthly, seasonal lump-sum, grace, after-sale, multi-harvest and custom proposals, and does not change an approved loan contract. Crop calendars are organisation records with a recorded source. Estimated dates stay labelled.
- External farmer data import is available at `/integrations`. CSV and Excel files are previewed after column mapping. Imports require a source, legal basis and consent reference. Duplicate external IDs are rejected. Farmer master records are not overwritten. No named external platform API is connected.
- English and Kiswahili can be switched without leaving the page. Module navigation, stress-test assumptions, seasonal assessment labels, import mapping labels and portfolio monitoring labels are translated. Currency formatting uses TZS. The crop catalogue contains Maize, Rice, Beans, Sunflower, Cassava, Coffee and Cotton. The location catalogue is empty because no administrative dataset was loaded.
- Agricultural portfolio monitoring is available at `/monitoring`, with filters, outstanding balance, repayments, PAR30, PAR60, PAR90, regional, crop and seasonal exposure, early warnings and documented formulas. Farmers are not classified as defaulters from agricultural predictions.
- Migrations `030` and `031` add the credit-intelligence tables, organisation isolation, consent-gated crop-cycle reads, import history and monitoring snapshots. They were applied only to the local databases.
- The mobile app can queue estimated planting, harvest and sale dates with a field capture. Sync still requires the existing Supabase configuration.
- The Expo app now covers farmer registration, sign-in, password reset, profile, farms, GPS, crop cycles, loan applications, consent-scoped lender invitations, documents, notifications, and lender review, portfolio, repayment, team and administrator billing views. English and Kiswahili persist on the device. Offline farm and crop captures use client identifiers so a retry does not create a second record. A newer server crop record returns a conflict and is not overwritten.
- Migration `032` adds those idempotent farm and crop capture functions and a conflict-aware crop-cycle save. It was applied only to local databases.
- A local Android release APK and AAB were built. The APK is signed with the Android debug certificate. It was not installed on a device or emulator. No iOS build was produced because this environment has no Xcode.
- The login page can switch between English and Kiswahili. Farmer dashboard links and notifications follow the selected language.

## Verification

- Fresh local install of bootstrap plus migrations `001`–`028`: succeeded earlier.
- Migration `029` applied on the local `agricredit_test`, `agricredit_fresh`, and `agricredit_upgrade` databases.
- Migrations `030` and `031` applied on those same local databases. Hosted Supabase was not contacted.
- SQL tests `001`–`018` on the local test database and on a fresh local install through migration `032`: passed.
- Migration `032` was also applied to the local upgrade database, and tests `016`–`018` passed there.
- Frontend unit tests: 83 passed.
- Frontend TypeScript, lint, and production build: passed.
- Mobile TypeScript and Expo Doctor: passed.
- Android `assembleRelease` and `bundleRelease`: succeeded locally. The APK certificate is `CN=Android Debug`.
- The disconnected stress-test, seasonal, import and monitoring screens were checked in a browser against a labelled synthetic portfolio. Charts appear only after a manager enters a probability of default.
- Landing page desktop and mobile layouts were checked in a browser. Farmer registration and organisation registration remain separate. Plan cards did not show invented prices.
- Authenticated browser workflows were not executed. No Supabase project credentials are available in this environment.
- Mobile app was typechecked. It was not run on an Android emulator, iOS simulator, or physical device.
- Document file bytes were not uploaded, because hosted storage is not configured here.

## Still incomplete

- Live registration, consent, loan, document, and billing workflows need a non-production Supabase project and public keys.
- Payment provider verification is not connected. Manual platform payment recording remains the only payment path, and it still requires an authorised administrator and a matching invoice.
- The original pickled yield model is still missing. The retrained sample model has weak holdout performance and must stay an underwriting note.
- Organisation renewal still depends on a verified payment recorded by a platform administrator.
- The Android APK was not installed or exercised on a device or emulator.
- No iOS development or release build was produced.
- Hosted migrations `025`–`032` were not applied.
- Store signing keys, an Apple Developer account, and a Google Play account are not configured.
- Remote push notifications are not configured. The mobile app can request permission and show a local repayment reminder.
- Authenticated save, import and monitoring workflows were not executed against a live Supabase project.
- Some older lender and farmer screens, crop names, uploaded column headers and calculated decision reasons remain in English after a language switch.
- No published private preview URL exists. Publishing was not approved.

## Required before production

1. Provide non-production Supabase URL and publishable key. Do not put a service-role key in the web or mobile app.
2. Apply migrations `025`–`032` to a non-production database only after explicit approval. Do not apply them to hosted production without approval.
3. Configure a payment provider secret before enabling webhooks.
4. Re-run authenticated end-to-end workflows against that database.
5. Approve any production deploy or store submission separately.
