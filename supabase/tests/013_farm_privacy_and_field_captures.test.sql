BEGIN;

SELECT extensions.plan(8);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000f001',
    'authenticated', 'authenticated',
    'farm-lender@example.invalid',
    '{"full_name":"Farm Lender"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000f002',
    'authenticated', 'authenticated',
    'farm-owner@example.invalid',
    '{"full_name":"Farm Owner"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000f003',
    'authenticated', 'authenticated',
    'farm-other@example.invalid',
    '{"full_name":"Other Farmer"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES (
    '00000000-0000-0000-0000-00000000f101',
    'Farm Organisation',
    'farm-org',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES (
    '00000000-0000-0000-0000-00000000f101',
    '00000000-0000-0000-0000-00000000f001',
    'ORG_ADMIN',
    'ACTIVE'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, phone, status)
VALUES
(
    '00000000-0000-0000-0000-00000000f201',
    '00000000-0000-0000-0000-00000000f002',
    'Farm Owner',
    '0722000001',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000f202',
    '00000000-0000-0000-0000-00000000f003',
    'Other Farmer',
    '0722000002',
    'ACTIVE'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f002', true);

SELECT public.register_own_farm(
    'Owner maize plot',
    'Mbeya',
    'Mbarali',
    'Rujewa',
    2.5,
    -8.9,
    33.45
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f003', true);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmer_farms),
    0::bigint,
    'A farmer cannot read another farmer farm'
);

SELECT extensions.throws_ok(
    $$ SELECT public.add_own_farm_crop(
        (SELECT id FROM public.farmer_farms LIMIT 1),
        'Maize',
        '2026 long rains',
        NULL, NULL, NULL, NULL, NULL
    ) $$,
    '42501',
    'Farm not found.',
    'A farmer cannot add a crop to another farmer farm'
);

RESET ROLE;
SET LOCAL ROLE anon;

SELECT extensions.throws_ok(
    $$ SELECT count(*) FROM public.farmer_farms $$,
    '42501',
    NULL,
    'Anonymous users cannot read farm records'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f001', true);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.list_authorised_farmer_farms(1)
    ),
    0::bigint,
    'A lender cannot read farms without an authorised farm-details link'
);

SELECT public.record_field_capture(
    '00000000-0000-0000-0000-00000000f101',
    'visit-1001',
    'field_visit',
    '{"note":"Observed maize stand"}'::jsonb,
    NOW()
);

SELECT public.record_field_capture(
    '00000000-0000-0000-0000-00000000f101',
    'visit-1001',
    'field_visit',
    '{"note":"Stale retry"}'::jsonb,
    NOW()
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.field_captures
        WHERE client_id = 'visit-1001'
    ),
    1::bigint,
    'Retrying a field capture does not create a duplicate'
);

SELECT extensions.is(
    (
        SELECT payload ->> 'note'
        FROM public.field_captures
        WHERE client_id = 'visit-1001'
    ),
    'Observed maize stand',
    'A retry does not overwrite the accepted field capture'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f002', true);

SELECT extensions.throws_ok(
    $$ SELECT public.record_field_capture(
        '00000000-0000-0000-0000-00000000f101',
        'visit-farmer',
        'field_visit',
        '{}'::jsonb,
        NOW()
    ) $$,
    '42501',
    'You are not authorised to record a field capture.',
    'A farmer cannot record a lender field capture'
);

RESET ROLE;
SET LOCAL ROLE anon;

SELECT extensions.ok(
    (SELECT count(*) FROM public.list_public_subscription_plans()) = 3,
    'Public plan catalogue lists the configured plans'
);

SELECT * FROM extensions.finish();

ROLLBACK;
