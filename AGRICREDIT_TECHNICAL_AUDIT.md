# AgriCredit Pro technical audit

Updated: 20 December 2026, 16:35 Asia/Shanghai

This note records findings verified against the implementation branch `cursor/agricredit-pro-implementation-23f3`, which started from `feature/agricredit-pro-completion` at `4f8ccdb9e7f89ab1c4d247884e15ee352ed925fb`. Hosted Supabase was not contacted.

## Relationship model

`farmer_organisation_links` is the authoritative farmer-lender relationship. `farmers.farmer_account_id` is a pointer maintained by invitation approval and link revocation. Migration `025` does not invent missing historical pointers.

## Consent

- An invitation without `farmer_account_id` cannot be approved by whoever holds the token.
- A different authenticated farmer cannot approve an invitation bound to another account.
- An active link cannot be rebound to a different organisation farmer record.
- Farmers can list invitations issued to their account through `list_my_farmer_invitations`.
- Consent approval, rejection, expiry, and revocation write `farmer_consent_events`.

## Subscription access

Ordinary organisation members no longer select `organisation_subscriptions` directly. They call `get_my_organisation_entitlements`. Invoice and payment rows remain limited to organisation administrators and platform administrators.

## Farmer portal return types

Local lending tables store principal, repayment, and payment amounts as double precision, and `loan_applications.date` as text. Farmer portal functions declared numeric and timestamptz results, so authorised reads failed. Migration `026` casts money values and returns the application date as text.

## Tests

SQL tests `001`–`014` passed on a fresh local database after migrations `001`–`028`. Farmer loan applications require an active consent link, and organisation invoice requests remain `OPEN` until a verified payment is recorded. Test `011` previously compared expired invitations by `created_at`. Inside one transaction those timestamps can tie, so the assertion now looks up the invitation by token hash.

## Remaining risks

- Authenticated browser workflows are blocked until Supabase public configuration is available.
- Payment webhooks reject every request while the provider is unconfigured.
- The Random Forest yield model is not connected to Next.js underwriting. A yield estimate must not be presented as a repayment probability.
- Mobile offline sync was typechecked and covered by a database idempotency test. It was not exercised on a device.
