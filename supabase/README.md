# AgriCredit Pro database

This directory holds local bootstrap files, forward migrations, and pgTAP tests. It does not contain hosted credentials.

## Local install

1. Create a local PostgreSQL database.
2. Apply `bootstrap/local_auth_stub.sql`.
3. Apply `bootstrap/base_lending_schema.sql`.
4. Apply every file in `migrations/` in filename order.
5. Run every file in `tests/` with `pg_prove`.

The current migration set ends at `20261220000035_staff_invites_activity_and_external_sources.sql`. The current SQL tests end at `021_staff_invites_activity_and_reminders.test.sql`.

## Hosted projects

- Do not apply these migrations to the original hosted Supabase project from this branch without explicit approval.
- Testing migrations belong only on the separate AgriCredit Pro Testing project, and only after that project is confirmed.
- Row level security stays enabled. Tests must not weaken policies.

## Client configuration

Web and mobile clients use the project URL and a publishable or anon key. They must not receive a service-role key or database password.
