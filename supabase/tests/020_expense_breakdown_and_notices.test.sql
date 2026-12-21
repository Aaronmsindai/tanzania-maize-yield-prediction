BEGIN;

SELECT extensions.plan(8);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000b001',
    'authenticated', 'authenticated',
    'cost-lender@example.invalid',
    '{"full_name":"Cost Lender"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000b002',
    'authenticated', 'authenticated',
    'cost-farmer@example.invalid',
    '{"full_name":"Cost Farmer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000b003',
    'authenticated', 'authenticated',
    'cost-other@example.invalid',
    '{"full_name":"Other Farmer"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES (
    '00000000-0000-0000-0000-00000000b101',
    'Cost Organisation',
    'cost-org',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES (
    '00000000-0000-0000-0000-00000000b101',
    '00000000-0000-0000-0000-00000000b001',
    'ORG_ADMIN',
    'ACTIVE'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, phone, status)
VALUES
(
    '00000000-0000-0000-0000-00000000b201',
    '00000000-0000-0000-0000-00000000b002',
    'Cost Farmer',
    '0744000001',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000b202',
    '00000000-0000-0000-0000-00000000b003',
    'Other Farmer',
    '0744000002',
    'ACTIVE'
);

INSERT INTO public.farmers (
    farmer_code, full_name, region, farm_size_ha, primary_crop, status, organisation_id, phone
)
VALUES (
    'COST-FARMER-001',
    'Cost Farmer Record',
    'Dodoma',
    2.0,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000b101',
    '0744000001'
);

INSERT INTO public.farmer_organisation_links (
    farmer_account_id, organisation_id, organisation_farmer_id, status
)
SELECT
    '00000000-0000-0000-0000-00000000b201',
    '00000000-0000-0000-0000-00000000b101',
    id,
    'ACTIVE'
FROM public.farmers
WHERE farmer_code = 'COST-FARMER-001';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b002', true);

SELECT public.register_own_farm(
    'Cost plot',
    'Dodoma',
    'Kongwa',
    'Mlali',
    2.0,
    -6.2,
    36.1
);

SELECT public.add_own_farm_crop(
    (SELECT id FROM public.farmer_farms WHERE name = 'Cost plot'),
    'Maize',
    '2026 long rains',
    DATE '2026-03-01',
    NULL, NULL, NULL, NULL
);

SELECT extensions.is(
    public.save_own_crop_cost_breakdown(
        (SELECT id FROM public.farmer_farm_crops WHERE crop = 'Maize'),
        20000, 30000, NULL, 15000, NULL, 5000, 4000, 1000
    ),
    75000::numeric,
    'A farmer can save a production-cost breakdown and the total is calculated'
);

SELECT extensions.is(
    (
        SELECT production_expenses
        FROM public.farmer_farm_crops
        WHERE farmer_account_id = '00000000-0000-0000-0000-00000000b201'
    ),
    75000::numeric,
    'The crop expense total matches the entered cost breakdown'
);

SELECT public.submit_own_loan_application(
    '00000000-0000-0000-0000-00000000b101',
    100000, 6, 12, 400000, 100000,
    'Seed and fertiliser',
    '2026 long rains',
    'Farmer submitted application',
    (SELECT id FROM public.farmer_farms WHERE name = 'Cost plot'),
    (SELECT id FROM public.farmer_farm_crops WHERE crop = 'Maize'),
    20000, 30000, NULL, 15000, NULL, 5000, 4000, 1000
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT total_expenses
        FROM public.loan_applications
        WHERE organisation_id = '00000000-0000-0000-0000-00000000b101'
    ),
    75000::double precision,
    'A farmer application uses the cost breakdown as total expenses'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b002', true);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.farmer_notifications
        WHERE farmer_account_id = '00000000-0000-0000-0000-00000000b201'
          AND title = 'Loan application received'
    ),
    1::bigint,
    'Submitting an application notifies the linked farmer'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.save_own_crop_cost_breakdown(
        (SELECT id FROM public.farmer_farm_crops LIMIT 1),
        1, 1, 1, 1, 1, 1, 1, 1
    ) $$,
    '42501',
    'Crop record not found.',
    'A farmer cannot save costs on another farmer crop'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmer_notifications),
    0::bigint,
    'A farmer cannot read another farmer application notice'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b001', true);

SELECT public.review_loan_application(
    (
        SELECT id
        FROM public.loan_applications
        WHERE organisation_id = '00000000-0000-0000-0000-00000000b101'
    ),
    'NEEDS_INFORMATION',
    'Internal underwriting note',
    NULL
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b002', true);

SELECT extensions.ok(
    NOT EXISTS (
        SELECT 1
        FROM public.farmer_notifications
        WHERE body ILIKE '%underwriting%'
           OR body ILIKE '%Internal%'
    ),
    'A status notice does not include the lender review comment'
);

SELECT extensions.ok(
    NOT has_function_privilege(
        'anon',
        'public.save_own_crop_cost_breakdown(uuid,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric)',
        'EXECUTE'
    ),
    'Anonymous users cannot save a crop cost breakdown'
);

SELECT * FROM extensions.finish();

ROLLBACK;
