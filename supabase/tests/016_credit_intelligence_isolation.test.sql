BEGIN;

SELECT extensions.plan(6);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000e001',
    'authenticated', 'authenticated',
    'intel-admin@example.invalid',
    '{"full_name":"Intel Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000e002',
    'authenticated', 'authenticated',
    'intel-other@example.invalid',
    '{"full_name":"Other Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000e003',
    'authenticated', 'authenticated',
    'intel-auditor@example.invalid',
    '{"full_name":"Intel Auditor"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES
(
    '00000000-0000-0000-0000-00000000e101',
    'Intel Organisation',
    'intel-org',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e102',
    'Other Intel Organisation',
    'other-intel-org',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES
(
    '00000000-0000-0000-0000-00000000e101',
    '00000000-0000-0000-0000-00000000e001',
    'ORG_ADMIN',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e102',
    '00000000-0000-0000-0000-00000000e002',
    'ORG_ADMIN',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e101',
    '00000000-0000-0000-0000-00000000e003',
    'AUDITOR',
    'ACTIVE'
);

INSERT INTO public.organisation_subscriptions (organisation_id, plan_id, status)
VALUES
('00000000-0000-0000-0000-00000000e101', 'STARTER', 'ACTIVE'),
('00000000-0000-0000-0000-00000000e102', 'STARTER', 'ACTIVE');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e001', true);

SELECT public.save_portfolio_simulation(
    '00000000-0000-0000-0000-00000000e101',
    'Base case',
    '3 applications',
    '{"probabilityOfDefault":0.08}'::JSONB,
    'stress-test-v1',
    '{"illustrative":true}'::JSONB
);

SELECT public.save_external_data_import(
    '00000000-0000-0000-0000-00000000e101',
    'Test cooperative',
    'CSV',
    'farmers.csv',
    'Farmer consent recorded by the organisation',
    'CONSENT-001',
    '[{"externalRecordId":"EXT-1","farmerName":"Asha"}]'::JSONB
);

RESET ROLE;

SELECT extensions.is(
    (SELECT count(*) FROM public.crop_catalogue),
    7::bigint,
    'The crop catalogue contains the configured Tanzanian crops'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.location_catalogue),
    0::bigint,
    'No geographic administrative records are invented'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e002', true);

SELECT extensions.is(
    (SELECT count(*) FROM public.portfolio_simulations),
    0::bigint,
    'Another organisation cannot read saved simulations'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.external_data_records),
    0::bigint,
    'Another organisation cannot read imported records'
);

SELECT extensions.throws_ok(
    $$ SELECT public.save_external_data_import(
        '00000000-0000-0000-0000-00000000e101',
        'Test cooperative',
        'CSV',
        'farmers.csv',
        'Farmer consent recorded by the organisation',
        'CONSENT-002',
        '[{"externalRecordId":"EXT-2","farmerName":"Juma"}]'::JSONB
    ) $$,
    '42501',
    'You are not authorised to import external farmer data.',
    'An administrator cannot import data into another organisation'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.save_portfolio_simulation(
        '00000000-0000-0000-0000-00000000e101',
        'Auditor attempt',
        'none',
        '{}'::JSONB,
        'stress-test-v1',
        '{}'::JSONB
    ) $$,
    '42501',
    'You are not authorised to save portfolio simulations.',
    'An auditor cannot save a portfolio simulation'
);

RESET ROLE;

SELECT * FROM extensions.finish();

ROLLBACK;
