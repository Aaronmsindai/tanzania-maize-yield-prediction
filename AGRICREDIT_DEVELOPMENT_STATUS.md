# AgriCredit Pro development status

Last updated: 20 December 2026, 16:35 Asia/Shanghai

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

## Verification

- Fresh local install of bootstrap plus migrations `001`–`028`: succeeded.
- Upgrade local install from migrations `001`–`024`, then `025`–`028`: succeeded.
- Reapplication of `025` and `026` on the fresh database: succeeded.
- SQL tests `001`–`014` on the fresh local database: passed.
- Frontend unit tests: 52 passed.
- Frontend TypeScript, lint, and production build: passed.
- Mobile TypeScript: passed.
- Web preview: Next.js development server on port 3000. Public pages load. Protected pages redirect to login because Supabase public environment variables are not set.
- Authenticated browser workflows were not executed. No Supabase project credentials are available in this environment.
- Mobile app was typechecked. It was not run on an Android emulator, iOS simulator, or physical device.

## Still incomplete

- Live registration, consent, loan, and billing workflows need a non-production Supabase project and public keys.
- Payment provider verification is not connected. Manual platform payment recording remains the only payment path, and it still requires an authorised administrator and a matching invoice.
- Document uploads and the maize yield model are not connected to Next.js underwriting.
- Organisation renewal still depends on a verified payment recorded by a platform administrator.
- Android and iOS release builds were not produced.

## Required before production

1. Provide non-production Supabase URL and publishable key. Do not put a service-role key in the web or mobile app.
2. Apply migrations `025`–`027` to a non-production database only after explicit approval. Do not apply them to hosted production without approval.
3. Configure a payment provider secret before enabling webhooks.
4. Re-run authenticated end-to-end workflows against that database.
5. Approve any production deploy or store submission separately.
