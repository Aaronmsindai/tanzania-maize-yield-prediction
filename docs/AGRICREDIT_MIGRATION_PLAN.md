# AgriCredit Pro hosted migration plan

This plan is for review. It does not authorise applying migrations to any hosted project.

- Original hosted Supabase project: do not apply these migrations.
- AgriCredit Pro Testing: apply only after the testing project is confirmed and this exact plan is approved.
- Local databases used for this review: `agricredit_test`, `agricredit_fresh`, `agricredit_upgrade`, `agricredit_release`.

Hosted migrations have not been applied. AgriCredit Pro Testing was reported with an empty public schema and no migration-history schema.

Migrations `001`–`024` cannot initialise that empty project by themselves. Migration `001` alters lending tables that it does not create. The fresh-install sequence therefore starts with `20261217000000_base_lending_tables.sql`.

Apply the files in filename order. Do not skip a file. Do not apply `bootstrap/local_auth_stub.sql` to hosted Supabase.

## Per-migration assessment

### 000 `20261217000000_base_lending_tables.sql`

- Purpose: create the lending tables that migration `001` alters, so an empty Supabase project can start the chain.
- Tables and objects: `loan_applications`, `farmers`, `loans`, `repayment_schedule`, `loan_payments`, `application_decision_history`.
- Dependencies: hosted Auth and the `public` schema. No local auth stub.
- Changes to existing data: none. Existing tables are left unchanged.
- Security: row level security is enabled later by migration `003`.
- RLS: not enabled by this file.
- Destructive: no.
- Rollback: restore the testing backup.
- Verification: `SELECT to_regclass('public.farmers');` returns the table, and a later apply of migration `001` succeeds.

### 001 `20261218000001_multi_organisation_foundation.sql`

- Purpose: create organisations and memberships, then attach existing lending rows to an organisation.
- Dependencies: the base lending tables from `000`.
- Empty-project note: on an empty database this file inserts the demo organisation `agricredit-pro-demo`. It does not invent farmer or loan rows.

### 025 `20261220000025_consent_billing_and_link_integrity.sql`

- Purpose: make `farmer_organisation_links` the authoritative farmer-lender relationship, record consent events, and limit subscription rows.
- Tables and objects: `farmer_consent_events`, invitation response functions, subscription select policy.
- Dependencies: farmer accounts and invitations from earlier migrations.
- Changes to existing data: none inserted. Existing links remain the relationship source.
- Security: unbound tokens cannot be approved. Farmers must authenticate before a link becomes active.
- RLS: subscription rows limited to organisation administrators and platform administrators.
- Destructive: no table drops. Function replacements change invitation behaviour.
- Rollback: restore the pre-migration testing backup. Locally, recreate the database.
- Verification: `SELECT to_regclass('public.farmer_consent_events');` and confirm a farmer cannot approve an invitation issued to another account.

### 026 `20261220000026_farmer_portal_return_types.sql`

- Purpose: cast farmer portal money and dates to the declared return types.
- Tables and objects: farmer portal loan, repayment, and application functions. No new tables.
- Dependencies: `025` and the farmer portal functions.
- Changes to existing data: none.
- Security: functions remain limited to the signed-in farmer.
- RLS: unchanged.
- Destructive: drops and recreates functions whose return types changed.
- Rollback: restore the testing backup.
- Verification: `SELECT * FROM public.get_farmer_portal_applications();` succeeds for a linked farmer and fails for another account.

### 027 `20261220000027_farms_field_captures_and_public_plans.sql`

- Purpose: farmer-owned farms and crops, consent-gated lender reads, idempotent field captures, and the public plan catalogue.
- Tables and objects: `farmer_farms`, `farmer_farm_crops`, `field_captures`, related functions, public plan catalogue function.
- Dependencies: farmer accounts, consents, and organisations.
- Changes to existing data: none inserted into farmer farm tables.
- Security: lenders read farm records only with farm-details consent.
- RLS: enabled on the new tables.
- Destructive: no.
- Rollback: restore the testing backup.
- Verification: `SELECT to_regclass('public.farmer_farms');` and a lender without consent cannot read another farmer's farm.

### 028 `20261220000028_farmer_applications_and_org_billing.sql`

- Purpose: linked farmers can submit loan applications. Organisation administrators can request billing without marking payment successful.
- Tables and objects: application and billing functions. No new payment table.
- Dependencies: `025` and `027`.
- Changes to existing data: none until a farmer submits an application or an administrator requests an invoice.
- Security: application submit requires an active link. Invoice request does not record a payment.
- RLS: billing writes stay behind security-definer functions.
- Destructive: replaces billing functions.
- Rollback: restore the testing backup.
- Verification: requesting an invoice leaves `billing_invoices.status = 'OPEN'` and does not insert a successful payment.

### 029 `20261220000029_documents_and_yield_assessments.sql`

- Purpose: private document metadata and lender-only yield assessments.
- Tables and objects: document and yield-assessment tables and functions.
- Dependencies: applications and farmer accounts.
- Changes to existing data: none inserted.
- Security: farmers cannot read yield assessments. Storage stays private.
- RLS: enabled.
- Destructive: no.
- Rollback: restore the testing backup.
- Verification: a farmer select on `yield_assessments` returns no lender assessment rows.

### 030 `20261220000030_credit_intelligence.sql`

- Purpose: credit-intelligence tables for simulations, seasonal cycles, imports, and monitoring.
- Tables and objects: intelligence tables, including the existing organisation import table `external_data_sources`, and related functions.
- Dependencies: organisations and loans.
- Changes to existing data: none invented. External sources stay unconfigured unless an organisation records its own import.
- Security: organisation-scoped reads.
- RLS: enabled.
- Destructive: no.
- Rollback: restore the testing backup.
- Verification: a member of organisation A cannot read organisation B intelligence rows.

### 031 `20261220000031_credit_intelligence_controls.sql`

- Purpose: tighten organisation isolation and consent-gated crop-cycle reads.
- Tables and objects: policies and intelligence functions. No new tables.
- Dependencies: `030`.
- Changes to existing data: none.
- Security: consent is required before a lender reads farmer crop cycles.
- RLS: policies replaced.
- Destructive: policy replacements only.
- Rollback: restore the testing backup.
- Verification: crop-cycle reads fail when farm-details consent is absent.

### 032 `20261220000032_mobile_offline_sync.sql`

- Purpose: idempotent farm and crop capture and conflict-aware crop-cycle save.
- Tables and objects: sync functions. No new tables.
- Dependencies: `027`.
- Changes to existing data: none until a client submits a capture.
- Security: captures stay inside the caller's farmer account or organisation.
- RLS: unchanged beyond the new functions.
- Destructive: function replacements.
- Rollback: restore the testing backup.
- Verification: repeating the same client capture id returns the existing record.

### 033 `20261220000033_farm_updates_and_field_officers.sql`

- Purpose: farmers can update their own farms and harvests. Adds `FIELD_OFFICER`. Auditors stay read-only.
- Tables and objects: role constraint, farm update functions, field-officer permissions.
- Dependencies: `027` and organisation members.
- Changes to existing data: none. Existing member roles stay as recorded.
- Security: field officers do not receive loan approval or repayment recording.
- RLS: farmer and field-capture policies updated.
- Destructive: role check constraint replaced to add `FIELD_OFFICER`.
- Rollback: restore the testing backup.
- Verification: a field officer call to `review_loan_application` is rejected.

### 034 `20261220000034_expense_breakdown_and_application_notices.sql`

- Purpose: crop cost columns, optional farm and crop on farmer applications, and farmer status notices without review comments.
- Tables and objects: cost columns on `farmer_farm_crops`, `save_own_crop_cost_breakdown`, replaced `submit_own_loan_application`, farmer notice trigger.
- Dependencies: `farmer_farm_crops`, `loan_applications`, `farmer_notifications`.
- Changes to existing data: new cost columns start empty on existing crop rows.
- Security: farmers cannot save costs on another farmer's crop. Notices omit review comments.
- RLS: existing farmer notification policy remains.
- Destructive: drops the 9-argument submit function and recreates it with defaulted extra arguments.
- Rollback: restore the testing backup.
- Verification: `SELECT column_name FROM information_schema.columns WHERE table_name = 'farmer_farm_crops' AND column_name = 'seeds_cost';`

### 035 `20261220000035_staff_invites_activity_and_external_sources.sql`

- Purpose: staff invitations, idempotent farmer registration, activity history, repayment reminders, organisation notices, and unconfigured agricultural context sources.
- Tables and objects: `organisation_farmer_captures`, `organisation_staff_invitations`, `organisation_notifications`, `repayment_reminder_log`, `agricultural_context_sources`, `agricultural_context_observations`.
- Dependencies: organisation members, farmer links, repayment schedules, invitation and audit functions.
- Changes to existing data: seeds agricultural context sources as `UNCONFIGURED`. No observations are inserted. Existing `external_data_sources` is left unchanged.
- Security: invitation tokens stored as SHA-256 hashes. A farmer account cannot accept a staff invitation. Context sources are seeded `UNCONFIGURED` and no observations are inserted.
- RLS: enabled on the new tables.
- Destructive: no. Existing `external_data_sources` is left unchanged.
- Rollback: restore the testing backup.
- Verification: `SELECT id, status FROM public.agricultural_context_sources;` returns only `UNCONFIGURED` sources, and `SELECT count(*) FROM public.agricultural_context_observations;` returns 0.

### 036 `20261220000036_preferences_roles_rules_and_consent.sql`

- Purpose: notification preferences and read state, permission-checked role changes, organisation review rules, farmer consent updates, subscription status notices, and a guarded observation recorder.
- Tables and objects: preference tables, `organisation_decision_rules`, role-change and consent functions, subscription refresh, replacement notice functions.
- Dependencies: `025`, `034`, and `035`.
- Changes to existing data: none until a user saves preferences or an administrator saves review rules. Default preferences remain enabled when no row exists.
- Security: administrators cannot change their own role. The last administrator cannot leave that role. Review rules always require a human decision. Farmers can change only their own consent. Observation recording requires a platform administrator and an `ACTIVE` source.
- RLS: enabled on the new tables. Clients use functions rather than direct table writes.
- Destructive: replaces notice, reminder, and invoice-request functions. Adds `CONSENT_UPDATED` to the consent event check.
- Rollback: restore the testing backup.
- Verification: `SELECT to_regclass('public.organisation_decision_rules');`, a field officer cannot call `change_organisation_member_role`, and `refresh_organisation_subscription_status` does not change loan payments.

### 037 `20261220000037_profile_channels_and_webhook_events.sql`

- Purpose: let organisation administrators update the organisation name and country, respect farmer invitation-notice preferences, catalogue unconfigured delivery channels, and keep a webhook event log that clients cannot write.
- Tables and objects: `notification_delivery_channels`, `billing_webhook_events`, `update_organisation_profile`, replaced `create_farmer_link_invitation`. `billing_webhook_events` is removed by `038` because `025` already created `payment_webhook_events`.
- Dependencies: `035` and `036`.
- Changes to existing data: seeds in-app delivery as `ACTIVE` and email, SMS, and push as `UNCONFIGURED`. No observations, messages, or payments are inserted.
- Security: only an organisation administrator can update that organisation. Invitation notices follow the farmer preference. Authenticated users can read the delivery catalogue and cannot insert webhook events.
- RLS: enabled on the new tables. Clients use functions for profile updates.
- Destructive: replaces the invitation function. The organisation slug is not changed by the profile function.
- Rollback: restore the testing backup.
- Verification: `SELECT id, status FROM public.notification_delivery_channels;`, a field officer cannot call `update_organisation_profile`, and a farmer with invitation updates turned off does not receive an invitation notice.

### 038 `20261220000038_webhook_event_consolidation.sql`

- Purpose: keep one subscription webhook event log and remove the duplicate table added by `037`.
- Tables and objects: `payment_webhook_events` from `025`; drop `billing_webhook_events`.
- Dependencies: `025` and `037`.
- Changes to existing data: drops `billing_webhook_events`. That table is not used to settle invoices.
- Security: platform administrators can read `payment_webhook_events`. Authenticated users still cannot insert webhook events. No payment is marked successful.
- RLS: enabled. A platform-admin select policy is added.
- Destructive: drops `billing_webhook_events`.
- Rollback: restore the testing backup.
- Verification: `SELECT to_regclass('public.billing_webhook_events');` returns null, `SELECT to_regclass('public.payment_webhook_events');` returns the table, and an authenticated insert into `payment_webhook_events` is rejected.

## Local testing results

- Empty local install of the auth stub plus migrations `000` through `038`: succeeded.
- SQL tests `001`–`025` on that fresh install: 338 passed.
- Applying `000` again on an existing local database left the existing tables unchanged.
- Hosted testing was not run. The testing project URL is known. The publishable or anon key is not available here.

### 039 `20261221000039_farmer_application_terms_and_drafts.sql`

- Purpose: show a consenting farmer the requested loan amount, term, rate, and purpose; make a mobile application retry return the existing application; and let a platform administrator list organisations and users.
- Tables and objects: `farmer_application_submissions`, replaced `get_farmer_portal_applications`, `submit_own_loan_application_once`, `list_platform_organisation_overview`, `list_platform_users`.
- Dependencies: `026`, `028`, `034`, and platform administrator checks.
- Changes to existing data: none inserted. Existing applications stay unchanged.
- Security: application terms still require `APPLICATION_STATUS` consent. Review comments and yield assessments are not returned. Submission identifiers are not readable by clients. Platform lists reject a non-administrator.
- RLS: enabled on `farmer_application_submissions`. Clients have no direct table grant.
- Destructive: replaces the farmer application status function. The previous return columns remain.
- Rollback: restore the testing backup.
- Verification: SQL test `026`, and `supabase/verify/hosted_testing_after_039.sql`.

## Local testing results

- Empty local install of the auth stub plus migrations `000` through `039`: succeeded.
- SQL tests `001`–`026` on that fresh install: 349 passed.
- Applying `000` again on an existing local database left the existing tables unchanged.
- Hosted testing was not run. AgriCredit Pro Testing answered without an API key with HTTP 401. The publishable or anon key is not available here.

## Approval required

Approve this exact file list, starting with `20261217000000_base_lending_tables.sql` and ending with `039`, before any hosted apply. After approval, apply only to AgriCredit Pro Testing, then run `supabase/verify/hosted_testing_after_039.sql` and re-run authenticated workflows. Do not apply the same files to the original hosted project.
