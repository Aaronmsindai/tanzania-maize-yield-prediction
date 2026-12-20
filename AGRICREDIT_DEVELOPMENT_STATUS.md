# AgriCredit Pro development status

Last updated: 20 December 2026, 17:20 Asia/Shanghai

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

## Verification

- Fresh local install of bootstrap plus migrations `001`–`028`: succeeded earlier.
- Migration `029` applied on the local `agricredit_test`, `agricredit_fresh`, and `agricredit_upgrade` databases.
- SQL tests `001`–`015` on the local test database: passed.
- Frontend unit tests: 57 passed.
- Frontend TypeScript, lint, and production build: passed.
- Mobile TypeScript: passed.
- Landing page desktop and mobile layouts were checked in a browser. Farmer registration and organisation registration remain separate. Plan cards did not show invented prices.
- Authenticated browser workflows were not executed. No Supabase project credentials are available in this environment.
- Mobile app was typechecked. It was not run on an Android emulator, iOS simulator, or physical device.
- Document file bytes were not uploaded, because hosted storage is not configured here.

## Still incomplete

- Live registration, consent, loan, document, and billing workflows need a non-production Supabase project and public keys.
- Payment provider verification is not connected. Manual platform payment recording remains the only payment path, and it still requires an authorised administrator and a matching invoice.
- The original pickled yield model is still missing. The retrained sample model has weak holdout performance and must stay an underwriting note.
- Organisation renewal still depends on a verified payment recorded by a platform administrator.
- Android and iOS release builds were not produced.
- Hosted migrations `025`–`029` were not applied.

## Required before production

1. Provide non-production Supabase URL and publishable key. Do not put a service-role key in the web or mobile app.
2. Apply migrations `025`–`029` to a non-production database only after explicit approval. Do not apply them to hosted production without approval.
3. Configure a payment provider secret before enabling webhooks.
4. Re-run authenticated end-to-end workflows against that database.
5. Approve any production deploy or store submission separately.
