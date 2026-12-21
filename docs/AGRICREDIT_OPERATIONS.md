# AgriCredit Pro operations

These notes prepare operators. They do not deploy production, apply hosted migrations, or start live payments.

## Environments

Keep local, testing, and production configuration separate.

| Surface | Public URL | Public key |
| --- | --- | --- |
| Web | `NEXT_PUBLIC_SUPABASE_URL` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| Mobile | `EXPO_PUBLIC_SUPABASE_URL` | `EXPO_PUBLIC_SUPABASE_ANON_KEY` |

Copy `frontend/.env.example` to `frontend/.env.local` and `mobile/.env.example` to `mobile/.env` only after the AgriCredit Pro Testing values are supplied through a secure channel. Do not paste those values into chat or commit them.

Web and mobile must use the same testing project. Production must use a different project.

## Database release

1. Review `docs/AGRICREDIT_MIGRATION_PLAN.md`.
2. Back up AgriCredit Pro Testing.
3. On an empty testing project, start with `20261217000000_base_lending_tables.sql`, then apply the remaining files in filename order only after explicit approval.
4. Do not apply the same files to the original hosted project.
5. If an apply fails, restore the testing backup. See `docs/AGRICREDIT_BACKUP_AND_RECOVERY.md`.

## Monitoring and logging

- Application errors should be recorded by the hosting platform's logs.
- Do not log access tokens, invitation tokens, webhook secrets, or document contents.
- Subscription webhook deliveries currently return an error and do not settle invoices.

## Redirects

- Web password recovery uses the web app origin and `/reset-password`.
- Mobile password recovery uses `agricreditpro://reset-password`. Add that URL to the testing project's allowed redirects after the testing project is confirmed.

## Rollback

- Application rollback is a previous reviewed commit on the development branch.
- Database rollback for a hosted testing apply is restoration of the pre-migration backup.
- Local databases can be recreated from `supabase/bootstrap/` and `supabase/migrations/`.

## What this environment will not do

- Deploy production.
- Apply production migrations.
- Initiate live subscription payments.
- Publish Android or iOS store builds.
