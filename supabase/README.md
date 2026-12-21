# AgriCredit Pro database

This directory holds local bootstrap files, forward migrations, and pgTAP tests. It does not contain hosted credentials.

## Local install

1. Create a local PostgreSQL database.
2. Apply `bootstrap/local_auth_stub.sql`. Hosted Supabase already has Auth. Do not apply this stub to a hosted project.
3. Apply every file in `migrations/` in filename order. The first file, `20261217000000_base_lending_tables.sql`, creates the lending tables that migration `001` alters.
4. `bootstrap/base_lending_schema.sql` remains available for older local installs. A new empty install does not need it if the migration folder is applied in full.
5. Run every file in `tests/` with `pg_prove`.

The current migration set starts at `20261217000000_base_lending_tables.sql` and ends at `20261221000039_farmer_application_terms_and_drafts.sql`. The current SQL tests end at `026_farmer_application_terms_and_drafts.test.sql`.

`scripts/local_fresh_install.sh` recreates a local database from the auth stub and the migration folder. It refuses a hosted connection string.

## Empty hosted project

Migrations `001`–`024` cannot initialise an empty public schema by themselves. Migration `001` alters `public.farmers`, `public.loan_applications`, `public.loans`, `public.repayment_schedule`, `public.loan_payments`, and `public.application_decision_history`. Those tables must exist first.

On an empty AgriCredit Pro Testing project, the approved apply order starts with `20261217000000_base_lending_tables.sql`, then `001` through `039`. Confirm the empty state first with `verify/hosted_testing_empty_project.sql`. After an approved apply, run `verify/hosted_testing_after_039.sql`.

Supabase CLI migration tracking uses the timestamped files in `supabase/migrations/`. The older `migrations/` folder at the repository root is historical and is not the CLI migration directory.

## Hosted projects

- Do not apply these migrations to the original hosted Supabase project from this branch without explicit approval.
- Testing migrations belong only on the separate AgriCredit Pro Testing project, and only after that project is confirmed.
- Row level security stays enabled. Tests must not weaken policies.

## Client configuration

Web and mobile clients use the project URL and a publishable or anon key. They must not receive a service-role key or database password.
