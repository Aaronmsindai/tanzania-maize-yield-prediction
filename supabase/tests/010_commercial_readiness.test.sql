BEGIN;

SELECT extensions.plan(22);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000c001',
    'authenticated', 'authenticated',
    'ready-admin@example.invalid',
    '{"full_name":"Ready Platform Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c002',
    'authenticated', 'authenticated',
    'ready-lender@example.invalid',
    '{"full_name":"Ready Lender"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c003',
    'authenticated', 'authenticated',
    'ready-farmer-one@example.invalid',
    '{"full_name":"Ready Farmer One"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c004',
    'authenticated', 'authenticated',
    'ready-farmer-two@example.invalid',
    '{"full_name":"Ready Farmer Two"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c005',
    'authenticated', 'authenticated',
    'ready-staff@example.invalid',
    '{"full_name":"Ready Staff"}'::jsonb
);

INSERT INTO public.platform_admins (user_id)
VALUES ('00000000-0000-0000-0000-00000000c001');

INSERT INTO public.organisations (id, name, slug, status)
VALUES
(
    '00000000-0000-0000-0000-00000000c101',
    'Shared Name Organisation',
    'ready-org-one',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000c102',
    'Shared Name Organisation',
    'ready-org-two',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES
(
    '00000000-0000-0000-0000-00000000c101',
    '00000000-0000-0000-0000-00000000c002',
    'ORG_ADMIN',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000c101',
    '00000000-0000-0000-0000-00000000c005',
    'CREDIT_OFFICER',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000c101',
    '00000000-0000-0000-0000-00000000c001',
    'AUDITOR',
    'ACTIVE'
);

INSERT INTO public.organisation_subscriptions (organisation_id, plan_id, status)
VALUES
(
    '00000000-0000-0000-0000-00000000c101',
    'STARTER',
    'TRIAL'
),
(
    '00000000-0000-0000-0000-00000000c102',
    'STARTER',
    'TRIAL'
)
ON CONFLICT (organisation_id) DO UPDATE
SET plan_id = EXCLUDED.plan_id, status = EXCLUDED.status;

INSERT INTO public.farmers (
    farmer_code, full_name, region, farm_size_ha, primary_crop, status, organisation_id, phone
)
VALUES
(
    'READY-FARMER-001',
    'Ready Farmer Record',
    'Mbeya',
    2.5,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000c101',
    '0700000001'
),
(
    'READY-FARMER-002',
    'Pending Farmer Record',
    'Mbeya',
    1.5,
    'Maize',
    'Pending',
    '00000000-0000-0000-0000-00000000c101',
    '0700000002'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, phone, status)
VALUES
(
    '00000000-0000-0000-0000-00000000c201',
    '00000000-0000-0000-0000-00000000c003',
    'Ready Farmer One',
    '0700000001',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000c202',
    '00000000-0000-0000-0000-00000000c004',
    'Ready Farmer Two',
    '0700000099',
    'ACTIVE'
);

SET LOCAL ROLE authenticated;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', true);

SELECT extensions.throws_ok(
    $$ SELECT public.record_subscription_payment(
        '00000000-0000-0000-0000-00000000c999',
        150000,
        'MANUAL_BANK',
        NULL
    ) $$,
    '42501',
    'Platform administrator permission required.',
    'Organisation staff cannot record subscription payments'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', true);

SELECT extensions.throws_ok(
    $$ SELECT public.change_organisation_plan(
        '00000000-0000-0000-0000-00000000c101',
        'GOLD'
    ) $$,
    'P0001',
    'Invalid subscription plan.',
    'Invalid plan identifiers are rejected'
);

SELECT public.create_subscription_invoice('00000000-0000-0000-0000-00000000c101');

SELECT extensions.is(
    (
        SELECT status
        FROM public.billing_invoices
        WHERE organisation_id = '00000000-0000-0000-0000-00000000c101'
        ORDER BY created_at DESC
        LIMIT 1
    ),
    'PAID',
    'Zero-value Starter invoices are settled without a positive payment'
);

SELECT public.change_organisation_plan(
    '00000000-0000-0000-0000-00000000c101',
    'PROFESSIONAL'
);

SELECT public.create_subscription_invoice('00000000-0000-0000-0000-00000000c101');

SELECT extensions.throws_ok(
    $$ SELECT public.record_subscription_payment(
        (SELECT id FROM public.billing_invoices WHERE organisation_id = '00000000-0000-0000-0000-00000000c101' AND status = 'OPEN' LIMIT 1),
        NULL,
        'MANUAL_BANK',
        NULL
    ) $$,
    'P0001',
    'Payment amount must be greater than zero.',
    'NULL payment amounts are rejected'
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_subscription_payment(
        (SELECT id FROM public.billing_invoices WHERE organisation_id = '00000000-0000-0000-0000-00000000c101' AND status = 'OPEN' LIMIT 1),
        150000,
        NULL,
        NULL
    ) $$,
    'P0001',
    'Payment method must be MANUAL_BANK or MOBILE_MONEY.',
    'NULL payment methods are rejected'
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_subscription_payment(
        (SELECT id FROM public.billing_invoices WHERE organisation_id = '00000000-0000-0000-0000-00000000c101' AND status = 'OPEN' LIMIT 1),
        150001,
        'MANUAL_BANK',
        NULL
    ) $$,
    'P0001',
    'Payment amount must exactly match the invoice amount.',
    'Overpayments are rejected'
);

SELECT public.record_subscription_payment(
    (SELECT id FROM public.billing_invoices WHERE organisation_id = '00000000-0000-0000-0000-00000000c101' AND status = 'OPEN' LIMIT 1),
    150000,
    'MOBILE_MONEY',
    'READY-REF-1'
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_subscription_payment(
        (SELECT id FROM public.billing_invoices WHERE organisation_id = '00000000-0000-0000-0000-00000000c101' AND amount_tzs = 150000 LIMIT 1),
        150000,
        'MANUAL_BANK',
        NULL
    ) $$,
    'P0001',
    'Only an open subscription invoice can be paid.',
    'Already-paid invoices cannot be paid again'
);

SELECT extensions.ok(
    (
        SELECT current_period_end > CURRENT_DATE
        FROM public.organisation_subscriptions
        WHERE organisation_id = '00000000-0000-0000-0000-00000000c101'
    ),
    'Paid subscriptions receive a future monthly period end'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', true);

SELECT extensions.throws_ok(
    $$ SELECT public.change_organisation_plan(
        '00000000-0000-0000-0000-00000000c101',
        'STARTER'
    ) $$,
    '42501',
    'Platform administrator permission required.',
    'Organisation staff cannot change subscription plans'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', true);
SELECT public.change_organisation_plan(
    '00000000-0000-0000-0000-00000000c101',
    'STARTER'
);

RESET ROLE;

INSERT INTO public.organisation_join_requests (organisation_id, user_id, status)
VALUES (
    '00000000-0000-0000-0000-00000000c101',
    '00000000-0000-0000-0000-00000000c004',
    'PENDING'
);

SET LOCAL ROLE authenticated;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', true);

SELECT extensions.throws_ok(
    $$ SELECT public.review_organisation_join_request(
        (SELECT id FROM public.organisation_join_requests WHERE user_id = '00000000-0000-0000-0000-00000000c004' LIMIT 1),
        'APPROVED',
        'AUDITOR'
    ) $$,
    'P0001',
    'The current subscription staff-seat limit has been reached.',
    'Starter staff-seat limits are enforced during membership approval'
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.farmer_accounts
        WHERE user_id = '00000000-0000-0000-0000-00000000c003'
    ),
    1::bigint,
    'Independent farmer accounts exist separately from staff seats'
);

SET LOCAL ROLE authenticated;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', true);

SELECT extensions.throws_ok(
    $$ SELECT public.update_organisation_farmer(
        (SELECT id FROM public.farmers WHERE farmer_code = 'READY-FARMER-001'),
        'A',
        NULL, NULL, 'Mbeya', NULL, NULL, 2.5, 'Maize'
    ) $$,
    'P0001',
    'Farmer name is required.',
    'Invalid farmer names are rejected'
);

SELECT extensions.throws_ok(
    $$ SELECT public.update_organisation_farmer(
        (SELECT id FROM public.farmers WHERE farmer_code = 'READY-FARMER-001'),
        'Ready Farmer Record',
        NULL, NULL, 'Mbeya', NULL, NULL, 0, 'Maize'
    ) $$,
    'P0001',
    'Farm size must be greater than zero.',
    'Invalid farm sizes are rejected'
);

SELECT public.update_organisation_farmer(
    (SELECT id FROM public.farmers WHERE farmer_code = 'READY-FARMER-001'),
    'Ready Farmer Record',
    '0700000001',
    NULL,
    'Mbeya',
    'Mbeya Urban',
    'Iyunga',
    2.5,
    'Maize'
);

SELECT extensions.ok(
    EXISTS (
        SELECT 1
        FROM public.audit_events
        WHERE action = 'FARMER_UPDATED'
          AND organisation_id = '00000000-0000-0000-0000-00000000c101'
    ),
    'Farmer updates create audit events'
);

SELECT extensions.throws_ok(
    $$ INSERT INTO public.loan_applications (
        organisation_id, farmer_id, date, region, area_ha, loan_amount,
        expected_revenue, interest_rate, total_expenses, term_months
    ) VALUES (
        '00000000-0000-0000-0000-00000000c101',
        (SELECT id FROM public.farmers WHERE farmer_code = 'READY-FARMER-002'),
        NOW(), 'Mbeya', 1.5, 100000, 200000, 10, 50000, 6
    ) $$,
    'P0001',
    'Only verified active farmers can be used in new loan applications.',
    'Pending farmers cannot be used in new loan applications'
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_explainable_risk_assessment(
        '00000000-0000-0000-0000-00000000c101',
        (SELECT id FROM public.farmers WHERE farmer_code = 'READY-FARMER-001'),
        NULL,
        140,
        'Suitable for officer review',
        '[]'::jsonb
    ) $$,
    'P0001',
    'Risk score must be between 0 and 100.',
    'Invalid risk scores are rejected'
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_explainable_risk_assessment(
        '00000000-0000-0000-0000-00000000c101',
        (SELECT id FROM public.farmers WHERE farmer_code = 'READY-FARMER-001'),
        NULL,
        70,
        'Approve immediately',
        '[]'::jsonb
    ) $$,
    'P0001',
    'Invalid risk recommendation.',
    'Invalid risk recommendations are rejected'
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_explainable_risk_assessment(
        '00000000-0000-0000-0000-00000000c101',
        (SELECT id FROM public.farmers WHERE farmer_code = 'READY-FARMER-001'),
        NULL,
        70,
        'Suitable for officer review',
        '{"key":"coverage"}'::jsonb
    ) $$,
    'P0001',
    'Risk factors must be a JSON array of at most 20 items.',
    'Invalid risk factor structures are rejected'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.record_explainable_risk_assessment(
        '00000000-0000-0000-0000-00000000c101',
        (SELECT id FROM public.farmers WHERE farmer_code = 'READY-FARMER-001'),
        NULL,
        70,
        'Suitable for officer review',
        '[]'::jsonb
    ) $$,
    '42501',
    'You are not authorised to record risk assessments.',
    'Independent farmers cannot record lender risk assessments'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', true);

SELECT invitation_token
FROM public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'READY-FARMER-001'),
    '0700000001',
    72
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.farmer_organisation_links
        WHERE farmer_account_id = '00000000-0000-0000-0000-00000000c201'
    ),
    0::bigint,
    'Phone matching alone cannot create a farmer link'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.respond_to_farmer_link_invitation(
        'missing-token',
        NULL,
        ARRAY['PROFILE']::TEXT[]
    ) $$,
    'P0001',
    'Decision must be APPROVED or REJECTED.',
    'NULL invitation decisions are rejected'
);

SELECT extensions.throws_ok(
    $$ SELECT public.respond_to_farmer_link_invitation(
        'missing-token',
        'MAYBE',
        ARRAY['PROFILE']::TEXT[]
    ) $$,
    'P0001',
    'Decision must be APPROVED or REJECTED.',
    'Invalid invitation decisions are rejected'
);

SELECT * FROM extensions.finish();

ROLLBACK;
