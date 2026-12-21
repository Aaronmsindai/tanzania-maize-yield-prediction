# Backup and recovery

This procedure is for operators. It does not authorise a production restore.

## Before a hosted migration

1. Confirm the target is AgriCredit Pro Testing, not the original hosted project.
2. Take a hosted backup or point-in-time snapshot using the Supabase project controls.
3. Record the migration file list and the backup time.
4. Apply migrations in filename order only after the plan is approved. An empty testing project starts with `20261217000000_base_lending_tables.sql`.
5. If an apply fails, stop and restore the testing project from the pre-migration backup. Do not continue to the next file.

## Local disposable databases

Local databases `agricredit_test`, `agricredit_fresh`, `agricredit_upgrade`, and `agricredit_release` can be recreated from `supabase/bootstrap/` and `supabase/migrations/`. They are not production backups.

## Application recovery

- Web and mobile clients do not store service-role credentials.
- Offline mobile captures stay on the device, keyed to the signed-in user, until the server accepts them.
- A failed sync keeps the local record and can be retried. A newer server record is marked as a conflict and is not overwritten. The farmer can then keep the server record or explicitly apply the device copy.

## What this environment has not done

No hosted backup, production restore, or hosted migration has been run.
