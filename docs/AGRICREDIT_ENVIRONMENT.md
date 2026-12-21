# AgriCredit Pro environment configuration

## Web

Create `frontend/.env.local` from `frontend/.env.example`.

Required public values:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Optional:

- `NEXT_PUBLIC_DEFAULT_LOCALE` (`en` or `sw`)

Server-only, later:

- `PAYMENT_WEBHOOK_SECRET`, only after a payment provider is selected. Leave it unset while the provider remains unconfigured.

## Mobile

Create `mobile/.env` from `mobile/.env.example`.

Required public values:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

Use the same testing project as the web app. Add `agricreditpro://reset-password` to that project's allowed redirect URLs.

## Rules

- Local, testing, and production values stay in separate files or host settings.
- Do not commit `.env.local` or `mobile/.env`.
- Do not put a service-role key in either client.
- Do not contact the original hosted Supabase project from this development line.
- Hosted migrations on AgriCredit Pro Testing require a separate approval of the exact migration plan.

The step-by-step testing setup is in `docs/AGRICREDIT_TESTING_SETUP.md`. `python3 scripts/check_testing_config.py` reports whether the public values are present and never prints the values.
