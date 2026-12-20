# AgriCredit Pro hosted migration plan

This plan is for review. It does not authorise applying migrations to any hosted project.

- Original hosted Supabase project: do not apply these migrations.
- AgriCredit Pro Testing: apply only after the testing project is confirmed and this exact plan is approved.
- Local databases already used for this review: `agricredit_test`, `agricredit_fresh`, `agricredit_upgrade`, `agricredit_release`.

Hosted migrations `025`–`035` have not been applied.

## Exact files

| File | Purpose |
| --- | --- |
| `20261220000025_consent_billing_and_link_integrity.sql` | Makes farmer-organisation links authoritative, records consent events, and limits subscription rows to administrators. |
| `20261220000026_farmer_portal_return_types.sql` | Casts farmer portal money and dates to the declared return types. |
| `20261220000027_farms_field_captures_and_public_plans.sql` | Adds farmer-owned farms and crops, consent-gated lender reads, idempotent field captures, and the public plan catalogue. |
| `20261220000028_farmer_applications_and_org_billing.sql` | Lets a linked farmer submit a loan application and lets an organisation request billing without marking payment successful. |
| `20261220000029_documents_and_yield_assessments.sql` | Adds private document metadata and lender-only yield assessments. |
| `20261220000030_credit_intelligence.sql` | Adds credit-intelligence tables for simulations, seasonal cycles, imports, and monitoring. |
| `20261220000031_credit_intelligence_controls.sql` | Tightens organisation isolation and consent-gated crop-cycle reads. |
| `20261220000032_mobile_offline_sync.sql` | Adds idempotent farm and crop capture and conflict-aware crop-cycle save. |
| `20261220000033_farm_updates_and_field_officers.sql` | Lets farmers update their own farms and harvests, adds `FIELD_OFFICER`, and keeps auditors read-only. |
| `20261220000034_expense_breakdown_and_application_notices.sql` | Adds crop cost columns, optional farm and crop on farmer applications, and farmer status notices without review comments. |
| `20261220000035_staff_invites_activity_and_external_sources.sql` | Adds staff invitations, idempotent farmer registration, activity history, repayment reminders, organisation notices, and unconfigured agricultural context sources. |

Apply the files in filename order. Do not skip a file.

## Schema changes in 034 and 035

`034`:

- Adds nullable non-negative cost columns on `farmer_farm_crops`.
- Adds nullable `farmer_farm_id` and `farmer_crop_id` on `loan_applications`.
- Replaces `submit_own_loan_application` with extra defaulted arguments so older 9-argument callers still work.
- Adds `save_own_crop_cost_breakdown`.
- Adds trigger `loan_applications_notify_farmer`.

`035`:

- Adds `organisation_farmer_captures`, `organisation_staff_invitations`, `organisation_notifications`, `repayment_reminder_log`, `agricultural_context_sources`, and `agricultural_context_observations`.
- Seeds three context sources as `UNCONFIGURED`. It does not insert observations.
- Adds staff invitation, activity, reminder, and idempotent farmer-registration functions.
- Adds trigger `loan_applications_notify_organisation`.

Existing organisation import table `external_data_sources` is left unchanged.

## Security implications

- Row level security stays enabled.
- New functions are revoked from `PUBLIC` and `anon`.
- Staff invitation tokens are stored as SHA-256 hashes.
- A farmer account cannot be invited as staff and cannot accept a staff invitation.
- Farmers cannot read organisation notifications or another farmer's cost records.
- Farmer activity summaries do not return lender review comments.
- Organisation activity is limited to organisation administrators and auditors.
- Repayment reminders can be created only by organisation administrators and loan managers.
- Agricultural context observations are readable only when a source is `ACTIVE`. Current sources are `UNCONFIGURED`, so no observations are exposed.

## Dependencies

- `025` depends on farmer accounts and invitations from `016`–`018`.
- `027`–`029` depend on farmer farms, consents, and applications.
- `032`–`033` depend on farms and organisation roles.
- `034` depends on `farmer_farm_crops`, `loan_applications`, and `farmer_notifications`.
- `035` depends on organisation members, farmer links, repayment schedules, and the earlier invitation and audit functions.
- `034` drops the 9-argument `submit_own_loan_application` and recreates it with defaulted extra arguments.

## Rollback strategy

These are forward migrations. There is no automatic down migration.

If a testing apply fails:

1. Stop. Do not continue to the next file.
2. Restore the testing project from the pre-migration backup.
3. Do not drop production objects on the original project, because these files must not be applied there.

Local rollback for a disposable database is to recreate the database and reapply bootstrap plus migrations through the last good file.

## Local testing results

- Fresh local install through `035`: succeeded.
- SQL tests `001`–`021` on `agricredit_test` and `agricredit_fresh`: 289 passed.
- Upgrade database received `034` and `035`. Tests `016`–`021` passed there.
- Hosted testing was not run. The testing URL and publishable key are not available here.

## Approval required

Approve this exact file list before any hosted apply. After approval, apply only to AgriCredit Pro Testing, then re-run authenticated workflows. Do not apply the same files to the original hosted project.
