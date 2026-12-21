BEGIN;

SELECT extensions.plan(24);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000f001',
    'authenticated', 'authenticated',
    'scenario-admin@example.invalid',
    '{"full_name":"Scenario Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000f002',
    'authenticated', 'authenticated',
    'scenario-farmer@example.invalid',
    '{"full_name":"Scenario Farmer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000f003',
    'authenticated', 'authenticated',
    'scenario-field@example.invalid',
    '{"full_name":"Scenario Field"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000f004',
    'authenticated', 'authenticated',
    'scenario-other@example.invalid',
    '{"full_name":"Other Farmer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000f005',
    'authenticated', 'authenticated',
    'scenario-invitee@example.invalid',
    '{"full_name":"Scenario Invitee"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000f006',
    'authenticated', 'authenticated',
    'scenario-outsider@example.invalid',
    '{"full_name":"Scenario Outsider"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES
(
    '00000000-0000-0000-0000-00000000f101',
    'Scenario Organisation',
    'scenario-org',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000f102',
    'Other Scenario Organisation',
    'other-scenario-org',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES
(
    '00000000-0000-0000-0000-00000000f101',
    '00000000-0000-0000-0000-00000000f001',
    'ORG_ADMIN',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000f101',
    '00000000-0000-0000-0000-00000000f003',
    'FIELD_OFFICER',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000f102',
    '00000000-0000-0000-0000-00000000f006',
    'ORG_ADMIN',
    'ACTIVE'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, phone, status)
VALUES
(
    '00000000-0000-0000-0000-00000000f201',
    '00000000-0000-0000-0000-00000000f002',
    'Scenario Farmer',
    '0755000001',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000f202',
    '00000000-0000-0000-0000-00000000f004',
    'Other Farmer',
    '0755000002',
    'ACTIVE'
);

INSERT INTO public.farmers (
    farmer_code, full_name, region, farm_size_ha, primary_crop, status, organisation_id, phone
)
VALUES (
    'SCENARIO-FARMER-001',
    'Scenario Farmer Record',
    'Dodoma',
    2.0,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000f101',
    '0755000001'
);

INSERT INTO public.organisation_subscriptions (
    organisation_id, plan_id, status, current_period_start, current_period_end, grace_until
)
VALUES (
    '00000000-0000-0000-0000-00000000f101',
    'STARTER',
    'ACTIVE',
    CURRENT_DATE - 40,
    CURRENT_DATE - 10,
    CURRENT_DATE - 3
)
ON CONFLICT (organisation_id) DO UPDATE
SET
    status = 'ACTIVE',
    current_period_start = CURRENT_DATE - 40,
    current_period_end = CURRENT_DATE - 10,
    grace_until = CURRENT_DATE - 3;

CREATE TEMP TABLE scenario_invitation (
    invitation_id UUID,
    invitation_token TEXT
);
GRANT SELECT, INSERT ON scenario_invitation TO authenticated;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f001', true);

INSERT INTO scenario_invitation
SELECT invitation_id, invitation_token
FROM public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'SCENARIO-FARMER-001'),
    '0755000001',
    72
);

SELECT extensions.lives_ok(
    $$ SELECT public.create_organisation_staff_invitation(
        '00000000-0000-0000-0000-00000000f101',
        'scenario-invitee@example.invalid',
        'AUDITOR',
        72
    ) $$,
    'An organisation administrator can invite staff'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f002', true);

SELECT public.respond_to_bound_farmer_invitation(
    (SELECT invitation_id FROM scenario_invitation),
    'APPROVED',
    ARRAY['PROFILE', 'FARM_DETAILS', 'APPLICATION_STATUS', 'LOAN_DETAILS']::TEXT[]
);

SELECT extensions.is(
    (
        SELECT status
        FROM public.farmer_organisation_links
        WHERE farmer_account_id = '00000000-0000-0000-0000-00000000f201'
    ),
    'ACTIVE',
    'A farmer invitation creates an active link only after the farmer accepts'
);

SELECT public.register_own_farm('Scenario plot', 'Dodoma', 'Kongwa', 'Mlali', 2.0, -6.2, 36.1);
SELECT public.add_own_farm_crop(
    (SELECT id FROM public.farmer_farms WHERE name = 'Scenario plot'),
    'Maize',
    '2026 long rains',
    DATE '2026-03-01',
    DATE '2026-08-01',
    1800,
    900000,
    0
);
SELECT public.save_own_crop_cost_breakdown(
    (SELECT id FROM public.farmer_farm_crops WHERE crop = 'Maize' AND farmer_account_id = '00000000-0000-0000-0000-00000000f201'),
    20000, 30000, NULL, 15000, NULL, 5000, 4000, 1000
);
SELECT public.submit_own_loan_application(
    '00000000-0000-0000-0000-00000000f101',
    120000, 6, 12, 900000, 75000,
    'Seed and fertiliser',
    '2026 long rains',
    'Farmer submitted application',
    (SELECT id FROM public.farmer_farms WHERE name = 'Scenario plot'),
    (SELECT id FROM public.farmer_farm_crops WHERE crop = 'Maize' AND farmer_account_id = '00000000-0000-0000-0000-00000000f201'),
    20000, 30000, NULL, 15000, NULL, 5000, 4000, 1000
);

SELECT extensions.is(
    (
        SELECT workflow_status
        FROM public.get_farmer_portal_applications()
        LIMIT 1
    ),
    'PENDING_REVIEW',
    'A farmer can track the submitted application status'
);

SELECT public.save_own_farmer_notification_preferences(FALSE, TRUE, TRUE);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f001', true);

SELECT public.review_loan_application(
    (
        SELECT id
        FROM public.loan_applications
        WHERE organisation_id = '00000000-0000-0000-0000-00000000f101'
    ),
    'NEEDS_INFORMATION',
    'Internal underwriting note',
    NULL
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f002', true);

SELECT extensions.ok(
    NOT EXISTS (
        SELECT 1
        FROM public.farmer_notifications
        WHERE body ILIKE '%underwriting%'
           OR body ILIKE '%Internal%'
    ),
    'A farmer status notice does not include the lender review comment'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.farmer_notifications
        WHERE title = 'Loan application update'
    ),
    0::bigint,
    'A farmer who disabled application notices does not receive the status notice'
);

SELECT public.mark_farmer_notification_read(
    (
        SELECT id
        FROM public.farmer_notifications
        WHERE title = 'Loan application received'
    )
);

SELECT extensions.ok(
    (
        SELECT read_at IS NOT NULL
        FROM public.farmer_notifications
        WHERE title = 'Loan application received'
    ),
    'A farmer can mark their own notification as read'
);

SELECT public.update_own_farmer_consent_scopes(
    (
        SELECT id
        FROM public.farmer_organisation_links
        WHERE farmer_account_id = '00000000-0000-0000-0000-00000000f201'
    ),
    ARRAY['PROFILE', 'APPLICATION_STATUS']::TEXT[]
);

SELECT extensions.ok(
    NOT EXISTS (
        SELECT 1
        FROM public.farmer_consents consent
        JOIN public.farmer_organisation_links link ON link.id = consent.link_id
        WHERE link.farmer_account_id = '00000000-0000-0000-0000-00000000f201'
          AND consent.scope = 'FARM_DETAILS'
          AND consent.revoked_at IS NULL
    ),
    'A farmer can withdraw a consent scope without deleting the relationship history'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f004', true);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmer_farms),
    0::bigint,
    'Another farmer cannot read the first farmer farm records'
);

SELECT extensions.throws_ok(
    $$ SELECT public.update_own_farmer_consent_scopes(
        (SELECT link_id FROM public.list_my_farmer_links() LIMIT 1),
        ARRAY['PROFILE']::TEXT[]
    ) $$,
    'Active farmer link not found.',
    'A farmer cannot change consent on a link they do not own'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.review_loan_application(
        (SELECT id FROM public.loan_applications WHERE organisation_id = '00000000-0000-0000-0000-00000000f101'),
        'APPROVED',
        'Field officer should not approve',
        NULL
    ) $$,
    'P0001',
    'You are not authorised to review applications.',
    'A field officer cannot approve a loan application'
);

SELECT extensions.throws_ok(
    $$ SELECT public.change_organisation_member_role(
        (SELECT id FROM public.organisation_members WHERE user_id = '00000000-0000-0000-0000-00000000f003'),
        'CREDIT_OFFICER'
    ) $$,
    '42501',
    'Only an organisation administrator can change a staff role.',
    'A field officer cannot change staff roles'
);

SELECT extensions.is(
    public.register_organisation_farmer_capture(
        '00000000-0000-0000-0000-00000000f101',
        'offline-farmer-1',
        'Offline Farmer',
        '0755000099',
        NULL,
        'Dodoma',
        'Kongwa',
        'Mlali',
        1.5,
        'Maize'
    ),
    public.register_organisation_farmer_capture(
        '00000000-0000-0000-0000-00000000f101',
        'offline-farmer-1',
        'Offline Farmer',
        '0755000099',
        NULL,
        'Dodoma',
        'Kongwa',
        'Mlali',
        1.5,
        'Maize'
    ),
    'Repeating an offline farmer registration returns the same farmer record'
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.farmers
        WHERE organisation_id = '00000000-0000-0000-0000-00000000f101'
          AND phone = '0755000099'
    ),
    1::bigint,
    'Repeated offline registration does not create a duplicate farmer'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f005', true);

SELECT public.respond_to_staff_invitation(
    (SELECT invitation_id FROM public.list_my_staff_invitations()),
    'ACCEPTED',
    NULL
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT role
        FROM public.organisation_members
        WHERE user_id = '00000000-0000-0000-0000-00000000f005'
    ),
    'AUDITOR',
    'Staff membership begins only after the invited account accepts'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f001', true);

SELECT public.change_organisation_member_role(
    (SELECT id FROM public.organisation_members WHERE user_id = '00000000-0000-0000-0000-00000000f003'),
    'AUDITOR'
);

SELECT extensions.throws_ok(
    $$ SELECT public.change_organisation_member_role(
        (SELECT id FROM public.organisation_members WHERE user_id = '00000000-0000-0000-0000-00000000f001'),
        'AUDITOR'
    ) $$,
    'P0001',
    'You cannot change your own organisation role.',
    'An administrator cannot change their own role'
);

SELECT public.save_organisation_decision_rules(
    '00000000-0000-0000-0000-00000000f101',
    1.40,
    TRUE
);

SELECT extensions.is(
    (
        SELECT minimum_coverage
        FROM public.get_organisation_decision_rules('00000000-0000-0000-0000-00000000f101')
    ),
    1.40::numeric,
    'An organisation administrator can save a review coverage rule'
);

SELECT extensions.ok(
    (
        SELECT human_review_required
        FROM public.get_organisation_decision_rules('00000000-0000-0000-0000-00000000f101')
    ),
    'Decision rules still require a human lending review'
);

SELECT public.review_loan_application(
    (
        SELECT id
        FROM public.loan_applications
        WHERE organisation_id = '00000000-0000-0000-0000-00000000f101'
    ),
    'APPROVED',
    'Officer approved after review',
    NULL
);

SELECT public.disburse_approved_application(
    (
        SELECT id
        FROM public.loan_applications
        WHERE organisation_id = '00000000-0000-0000-0000-00000000f101'
    ),
    CURRENT_DATE
);

SELECT public.record_loan_payment(
    (
        SELECT schedule.id
        FROM public.repayment_schedule schedule
        JOIN public.loans loan ON loan.id = schedule.loan_id
        WHERE loan.organisation_id = '00000000-0000-0000-0000-00000000f101'
        ORDER BY schedule.installment_no
        LIMIT 1
    ),
    (
        SELECT schedule.amount_due
        FROM public.repayment_schedule schedule
        JOIN public.loans loan ON loan.id = schedule.loan_id
        WHERE loan.organisation_id = '00000000-0000-0000-0000-00000000f101'
        ORDER BY schedule.installment_no
        LIMIT 1
    ),
    CURRENT_DATE,
    'Cash',
    'SCENARIO-PAY-1',
    NULL
);

SELECT extensions.is(
    (
        SELECT COALESCE(SUM(schedule.amount_due - schedule.amount_paid), 0)
        FROM public.repayment_schedule schedule
        WHERE schedule.organisation_id = '00000000-0000-0000-0000-00000000f101'
    ),
    (
        SELECT loan.total_repayment - (
            SELECT schedule.amount_due
            FROM public.repayment_schedule schedule
            WHERE schedule.organisation_id = '00000000-0000-0000-0000-00000000f101'
            ORDER BY schedule.installment_no
            LIMIT 1
        )
        FROM public.loans loan
        WHERE loan.organisation_id = '00000000-0000-0000-0000-00000000f101'
    ),
    'Paying one instalment reduces the outstanding schedule balance by that instalment'
);

SELECT public.request_organisation_subscription_invoice('00000000-0000-0000-0000-00000000f101');

SELECT extensions.is(
    public.refresh_organisation_subscription_status('00000000-0000-0000-0000-00000000f101'),
    'SUSPENDED',
    'An expired subscription past its grace period is suspended'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.loan_payments payment
        JOIN public.loans loan ON loan.id = payment.loan_id
        WHERE loan.organisation_id = '00000000-0000-0000-0000-00000000f101'
    ),
    1::bigint,
    'A subscription status change does not create or remove loan payments'
);

SELECT extensions.ok(
    EXISTS (
        SELECT 1
        FROM public.organisation_notifications
        WHERE organisation_id = '00000000-0000-0000-0000-00000000f101'
          AND title = 'Subscription invoice opened'
          AND body ILIKE '%separate from farmer loan%'
    ),
    'A subscription invoice notice stays separate from loan transactions'
);

SELECT public.mark_organisation_notification_read(
    (
        SELECT id
        FROM public.organisation_notifications
        WHERE user_id = '00000000-0000-0000-0000-00000000f001'
        ORDER BY created_at DESC
        LIMIT 1
    )
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f006', true);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.loan_applications
        WHERE organisation_id = '00000000-0000-0000-0000-00000000f101'
    ),
    0::bigint,
    'An administrator from another organisation cannot read these applications'
);

SELECT extensions.throws_ok(
    $$ SELECT public.save_organisation_decision_rules(
        '00000000-0000-0000-0000-00000000f101',
        1.10,
        TRUE
    ) $$,
    '42501',
    'Only an organisation administrator can change decision rules.',
    'An outsider cannot change another organisation decision rules'
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_agricultural_context_observation(
        'weather-unconfigured',
        'TZ',
        'Dodoma',
        'Kongwa',
        CURRENT_DATE,
        'rainfall_mm',
        12,
        'mm',
        'MEASURED'
    ) $$,
    '42501',
    'Platform administrator permission required.',
    'An organisation user cannot record agricultural context observations'
);

SELECT * FROM extensions.finish();

ROLLBACK;
