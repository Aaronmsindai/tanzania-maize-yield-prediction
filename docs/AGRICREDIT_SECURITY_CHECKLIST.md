# AgriCredit Pro security checklist

This checklist records the controls that the application is expected to keep. It does not replace authenticated testing on AgriCredit Pro Testing.

## Authentication

- Web clients use `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Mobile clients use `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- A service-role key, database password, or signing secret must not be placed in web or mobile client configuration.
- Protected web routes redirect to sign-in when a session is missing.
- Mobile sessions are stored with Expo SecureStore.

## Authorisation

- Row level security stays enabled.
- Farmers read only their own farmer records and authorised linked information.
- A lender cannot link an existing farmer account until the farmer signs in and accepts the invitation.
- Farmers can review, update, and revoke consent.
- Farmers do not receive lender review comments.
- Field officers cannot approve loans, change staff roles, or record repayments.
- Auditors remain read-only.
- An organisation administrator cannot change their own role, and the last administrator cannot leave that role.
- Only an organisation administrator can update the organisation name and country.
- Organisation subscription invoices stay separate from farmer loan disbursements and repayments.

## Webhooks and notifications

- `POST /api/billing/webhook` rejects deliveries while `PAYMENT_WEBHOOK_SECRET` is unset.
- Subscription webhook idempotency uses `payment_webhook_events`. Clients cannot insert those rows.
- A configured secret requires an HMAC signature. Even a valid signature does not mark an invoice paid until a provider is selected and enabled.
- Email, SMS, and push channels remain `UNCONFIGURED`. In-app notices remain the active channel.
- Invitation notices respect the farmer's invitation preference.

## Storage and offline data

- Application documents stay in private storage.
- Offline mobile captures are keyed to the signed-in user. Signing out clears the in-memory queue view so another user does not see the previous user's unsynchronised records.

## What still needs hosted verification

Authenticated browser and device tests, storage policy checks against AgriCredit Pro Testing, and hosted RLS checks remain blocked until the testing project's public URL and publishable or anon key are configured securely.
