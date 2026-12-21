BEGIN;

SELECT extensions.plan(7);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000a001',
    'authenticated', 'authenticated',
    'apply-admin@example.invalid',
    '{"full_name":"Apply Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a002',
    'authenticated', 'authenticated',
    'apply-officer@example.invalid',
    '{"full_name":"Apply Officer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a003',
    'authenticated', 'authenticated',
    'apply-farmer@example.invalid',
    '{"full_name":"Apply Farmer"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES (
    '00000000-0000-0000-0000-00000000a101',
    'Apply Organisation',
    'apply-org',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES
(
    '00000000-0000-0000-0000-00000000a101',
    '00000000-0000-0000-0000-00000000a001',
    'ORG_ADMIN',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000a101',
    '00000000-0000-0000-0000-00000000a002',
    'CREDIT_OFFICER',
    'ACTIVE'
);

INSERT INTO public.organisation_subscriptions (organisation_id, plan_id, status)
VALUES (
    '00000000-0000-0000-0000-00000000a101',
    'STARTER',
    'ACTIVE'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, phone, status)
VALUES (
    '00000000-0000-0000-0000-00000000a201',
    '00000000-0000-0000-0000-00000000a003',
    'Apply Farmer',
    '0733000001',
    'ACTIVE'
);

INSERT INTO public.farmers (
    farmer_code, full_name, region, farm_size_ha, primary_crop, status, organisation_id, phone
)
VALUES (
    'APPLY-FARMER-001',
    'Apply Farmer Record',
    'Mbeya',
    2.0,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000a101',
    '0733000001'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.submit_own_loan_application(
        '00000000-0000-0000-0000-00000000a101',
        100000, 6, 12, 400000, 100000, 'Seed and fertiliser', '2026', NULL
    ) $$,
    '42501',
    'An approved lender link is required before applying.',
    'A farmer cannot apply before approving a lender link'
);

RESET ROLE;

INSERT INTO public.farmer_organisation_links (
    farmer_account_id, organisation_id, organisation_farmer_id, status
)
SELECT
    '00000000-0000-0000-0000-00000000a201',
    '00000000-0000-0000-0000-00000000a101',
    id,
    'ACTIVE'
FROM public.farmers
WHERE farmer_code = 'APPLY-FARMER-001';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a003', true);

SELECT public.submit_own_loan_application(
    '00000000-0000-0000-0000-00000000a101',
    100000,
    6,
    12,
    400000,
    100000,
    'Seed and fertiliser',
    '2026 long rains',
    'Farmer submitted application'
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT repayment_coverage
        FROM public.loan_applications
        WHERE loan_purpose = 'Seed and fertiliser'
    ),
    300000::double precision / 106000::double precision,
    'Farmer application stores server-calculated repayment coverage'
);

SELECT extensions.is(
    (
        SELECT prob_high_yield
        FROM public.loan_applications
        WHERE loan_purpose = 'Seed and fertiliser'
    ),
    NULL::double precision,
    'Farmer application does not store a yield probability'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a002', true);

SELECT extensions.throws_ok(
    $$ SELECT public.select_organisation_plan(
        '00000000-0000-0000-0000-00000000a101',
        'PROFESSIONAL'
    ) $$,
    '42501',
    'Organisation administrator permission required.',
    'A credit officer cannot change the organisation plan'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a001', true);

SELECT public.select_organisation_plan(
    '00000000-0000-0000-0000-00000000a101',
    'PROFESSIONAL'
);
SELECT public.request_organisation_subscription_invoice(
    '00000000-0000-0000-0000-00000000a101'
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT status
        FROM public.billing_invoices
        WHERE organisation_id = '00000000-0000-0000-0000-00000000a101'
    ),
    'OPEN',
    'An organisation invoice request stays open until payment is verified'
);

SELECT extensions.is(
    (
        SELECT amount_tzs
        FROM public.billing_invoices
        WHERE organisation_id = '00000000-0000-0000-0000-00000000a101'
    ),
    150000::numeric,
    'The invoice uses the configured professional plan amount'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a001', true);
SELECT public.cancel_organisation_subscription(
    '00000000-0000-0000-0000-00000000a101'
);
RESET ROLE;

SELECT extensions.is(
    (
        SELECT status
        FROM public.organisation_subscriptions
        WHERE organisation_id = '00000000-0000-0000-0000-00000000a101'
    ),
    'CANCELLED',
    'An organisation administrator can cancel the subscription'
);

SELECT * FROM extensions.finish();

ROLLBACK;
