BEGIN;

SELECT extensions.plan(5);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000f001',
    'authenticated', 'authenticated',
    'intel-manager@example.invalid',
    '{"full_name":"Intel Manager"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000f002',
    'authenticated', 'authenticated',
    'intel-outsider@example.invalid',
    '{"full_name":"Intel Outsider"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES
(
    '00000000-0000-0000-0000-00000000f101',
    'Control Organisation',
    'control-org',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000f102',
    'Outside Control Organisation',
    'outside-control-org',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES
(
    '00000000-0000-0000-0000-00000000f101',
    '00000000-0000-0000-0000-00000000f001',
    'LOAN_MANAGER',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000f102',
    '00000000-0000-0000-0000-00000000f002',
    'ORG_ADMIN',
    'ACTIVE'
);

INSERT INTO public.organisation_subscriptions (organisation_id, plan_id, status)
VALUES
('00000000-0000-0000-0000-00000000f101', 'STARTER', 'ACTIVE'),
('00000000-0000-0000-0000-00000000f102', 'STARTER', 'ACTIVE');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f001', true);

SELECT public.save_portfolio_simulation(
    '00000000-0000-0000-0000-00000000f101',
    'Manager case',
    '1 application',
    '{"probabilityOfDefault":0.08}'::JSONB,
    'stress-test-v1',
    '{"illustrative":true}'::JSONB
);

SELECT public.save_monitoring_snapshot(
    '00000000-0000-0000-0000-00000000f101',
    '2026-12-20',
    '{"par30":0}'::JSONB
);

RESET ROLE;

SELECT extensions.is(
    (SELECT count(*) FROM public.portfolio_simulations WHERE organisation_id = '00000000-0000-0000-0000-00000000f101'),
    1::bigint,
    'A loan manager can save an illustrative simulation'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.portfolio_monitoring_snapshots WHERE organisation_id = '00000000-0000-0000-0000-00000000f101'),
    1::bigint,
    'A loan manager can save a monitoring snapshot'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f002', true);

SELECT extensions.is(
    (SELECT count(*) FROM public.portfolio_simulations),
    0::bigint,
    'Another organisation cannot read saved simulations'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.portfolio_monitoring_snapshots),
    0::bigint,
    'Another organisation cannot read monitoring snapshots'
);

SELECT extensions.throws_ok(
    $$ SELECT public.save_external_data_mapping(
        '00000000-0000-0000-0000-00000000f101',
        'Cooperative map',
        '{"externalRecordId":"External ID"}'::JSONB
    ) $$,
    '42501',
    'You are not authorised to save import mappings.',
    'An administrator cannot save a mapping for another organisation'
);

RESET ROLE;

SELECT * FROM extensions.finish();

ROLLBACK;
