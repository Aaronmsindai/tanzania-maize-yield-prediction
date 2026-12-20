# AgriCredit Pro hosted migration plan

This plan is for review. It does not authorise applying migrations to any hosted project.

- Original hosted Supabase project: do not apply these migrations.
- AgriCredit Pro Testing: apply only after the testing project is confirmed and this exact plan is approved.
- Local databases used for this review: `agricredit_test`, `agricredit_fresh`, `agricredit_upgrade`, `agricredit_release`.

Hosted migrations `025`–`036` have not been applied.

Apply the files in filename order. Do not skip a file.

## Per-migration assessment

### 025 `20261220000025_consent_billing_and_link_integrity.sql`

- Purpose: make `farmer_organisation_links` the authoritative farmer-lender relationship, record consent events, and limit subscription rows.
- Objects: consent event table and functions, invitation response functions, subscription select policy.
- Dependencies: farmer accounts and invitations from earlier migrations.
- Security: unbound tokens cannot be approved. Farmers must authenticate before a link becomes active.
- RLS: subscription rows limited to organisation administrators and platform administrators.
- Destructive: no table drops. Function replacements change invitation behaviour.
- Rollback: restore the pre-migration testing backup. Locally, recreate the database.
- Verification: `SELECT proname FROM pg_proc WHERE proname = 'respond_to_bound_farmer_invitation';` and confirm a farmer cannot approve an invitation issued to another account.

### 026 `20261220000026_farmer_portal_return_types.sql`

- Purpose: cast farmer portal money and dates to the declared return types.
- Objects: farmer portal loan, repayment, and application functions.
- Dependencies: `025` and the farmer portal functions.
- Security: functions remain limited to the signed-in farmer.
- RLS: unchanged.
- Destructive: drops and recreates functions whose return types changed.
- Rollback: restore the testing backup.
- Verification: `SELECT * FROM public.get_farmer_portal_applications();` succeeds for a linked farmer and fails for another account.

### 027 `20261220000027_farms_field_captures_and_public_plans.sql`

- Purpose: farmer-owned farms and crops, consent-gated lender reads, idempotent field captures, and the public plan catalogue.
- Objects: `farmer_farms`, `farmer_farm_crops`, `field_captures`, related functions.
- Dependencies: farmer accounts, consents, and organisations.
- Security: lenders read farm records only with farm-details consent.
- RLS: enabled on the new tables.
- Destructive: no.
- Rollback: restore the testing backup.
- Verification: `SELECT to_regclass('public.farmer_farms');` and a lender without consent cannot read another farmer's farm.

### 028 `20261220000028_farmer_applications_and_org_billing.sql`

- Purpose: linked farmers can submit loan applications. Organisation administrators can request billing without marking payment successful.
- Objects: application and billing functions.
- Dependencies: `025` and `027`.
- Security: application submit requires an active link. Invoice request does not record a payment.
- RLS: billing writes stay behind security-definer functions.
- Destructive: replaces billing functions.
- Rollback: restore the testing backup.
- Verification: requesting an invoice leaves `billing_invoices.status = 'OPEN'` and does not insert a successful payment.

### 029 `20261220000029_documents_and_yield_assessments.sql`

- Purpose: private document metadata and lender-only yield assessments.
- Objects: document and yield-assessment tables and functions.
- Dependencies: applications and farmer accounts.
- Security: farmers cannot read yield assessments. Storage stays private.
- RLS: enabled.
- Destructive: no.
- Rollback: restore the testing backup.
- Verification: a farmer select on `yield_assessments` returns no lender assessment rows.

### 030 `20261220000030_credit_intelligence.sql`

- Purpose: credit-intelligence tables for simulations, seasonal cycles, imports, and monitoring.
- Objects: intelligence tables and functions.
- Dependencies: organisations and loans.
- Security: organisation-scoped reads.
- RLS: enabled.
- Destructive: no.
- Rollback: restore the testing backup.
- Verification: a member of organisation A cannot read organisation B intelligence rows.

### 031 `20261220000031_credit_intelligence_controls.sql`

- Purpose: tighten organisation isolation and consent-gated crop-cycle reads.
- Objects: policies and intelligence functions.
- Dependencies: `030`.
- Security: consent is required before a lender reads farmer crop cycles.
- RLS: policies replaced.
- Destructive: policy replacements only.
- Rollback: restore the testing backup.
- Verification: crop-cycle reads fail when farm-details consent is absent.

### 032 `20261220000032_mobile_offline_sync.sql`

- Purpose: idempotent farm and crop capture and conflict-aware crop-cycle save.
- Objects: sync functions.
- Dependencies: `027`.
- Security: captures stay inside the caller's farmer account or organisation.
- RLS: unchanged beyond the new functions.
- Destructive: function replacements.
- Rollback: restore the testing backup.
- Verification: repeating the same client capture id returns the existing record.

### 033 `20261220000033_farm_updates_and_field_officers.sql`

- Purpose: farmers can update their own farms and harvests. Adds `FIELD_OFFICER`. Auditors stay read-only.
- Objects: role constraint, farm update functions, field-officer permissions.
- Dependencies: `027` and organisation members.
- Security: field officers do not receive loan approval or repayment recording.
- RLS: farmer and field-capture policies updated.
- Destructive: role check constraint replaced to add `FIELD_OFFICER`.
- Rollback: restore the testing backup.
- Verification: a field officer call to `review_loan_application` is rejected.

### 034 `20261220000034_expense_breakdown_and_application_notices.sql`

- Purpose: crop cost columns, optional farm and crop on farmer applications, and farmer status notices without review comments.
- Objects: cost columns, `save_own_crop_cost_breakdown`, replaced `submit_own_loan_application`, farmer notice trigger.
- Dependencies: `farmer_farm_crops`, `loan_applications`, `farmer_notifications`.
- Security: farmers cannot save costs on another farmer's crop. Notices omit review comments.
- RLS: existing farmer notification policy remains.
- Destructive: drops the 9-argument submit function and recreates it with defaulted extra arguments.
- Rollback: restore the testing backup.
- Verification: `SELECT column_name FROM information_schema.columns WHERE table_name = 'farmer_farm_crops' AND column_name = 'seeds_cost';`

### 035 `20261220000035_staff_invites_activity_and_external_sources.sql`

- Purpose: staff invitations, idempotent farmer registration, activity history, repayment reminders, organisation notices, and unconfigured agricultural context sources.
- Objects: `organisation_farmer_captures`, `organisation_staff_invitations`, `organisation_notifications`, `repayment_reminder_log`, `agricultural_context_sources`, `agricultural_context_observations`.
- Dependencies: organisation members, farmer links, repayment schedules, invitation and audit functions.
- Security: invitation tokens stored as SHA-256 hashes. A farmer account cannot accept a staff invitation. Context sources are seeded `UNCONFIGURED` and no observations are inserted.
- RLS: enabled on the new tables.
- Destructive: no. Existing `external_data_sources` is left unchanged.
- Rollback: restore the testing backup.
- Verification: `SELECT id, status FROM public.agricultural_context_sources;` returns only `UNCONFIGURED` sources, and `SELECT count(*) FROM public.agricultural_context_observations;` returns 0.

### 036 `20261220000036_preferences_roles_rules_and_consent.sql`

- Purpose: notification preferences and read state, permission-checked role changes, organisation review rules, farmer consent updates, subscription status notices, and a guarded observation recorder.
- Objects: preference tables, `organisation_decision_rules`, role-change and consent functions, subscription refresh, replacement notice functions.
- Dependencies: `025`, `034`, and `035`.
- Security: administrators cannot change their own role. The last administrator cannot leave that role. Review rules always require a human decision. Farmers can change only their own consent. Observation recording requires a platform administrator and an `ACTIVE` source.
- RLS: enabled on the new tables. Clients use functions rather than direct table writes.
- Destructive: replaces notice, reminder, and invoice-request functions. Adds `CONSENT_UPDATED` to the consent event check.
- Rollback: restore the testing backup.
- Verification: `SELECT to_regclass('public.organisation_decision_rules');`, a field officer cannot call `change_organisation_member_role`, and `refresh_organisation_subscription_status` does not change loan payments.

## Local testing results

- Fresh local install through `036`: succeeded.
- SQL tests `001`–`022` on `agricredit_test` and `agricredit_fresh`: 313 passed.
- Upgrade database received `036`. Tests `016`–`022` passed there: 76 passed.
- Hosted testing was not run. The testing URL and publishable key are not available here.

## Approval required

Approve this exact file list, including `036`, before any hosted apply. After approval, apply only to AgriCredit Pro Testing, then re-run authenticated workflows. Do not apply the same files to the original hosted project.
