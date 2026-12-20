BEGIN;

SELECT extensions.plan(12);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000a001',
    'authenticated', 'authenticated',
    'field-admin@example.invalid',
    '{"full_name":"Field Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a002',
    'authenticated', 'authenticated',
    'field-officer@example.invalid',
    '{"full_name":"Field Officer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a003',
    'authenticated', 'authenticated',
    'field-auditor@example.invalid',
    '{"full_name":"Field Auditor"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a004',
    'authenticated', 'authenticated',
    'farm-editor@example.invalid',
    '{"full_name":"Farm Editor"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a005',
    'authenticated', 'authenticated',
    'farm-stranger@example.invalid',
    '{"full_name":"Farm Stranger"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES (
    '00000000-0000-0000-0000-00000000a101',
    'Field Organisation',
    'field-org',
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
    'FIELD_OFFICER',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000a101',
    '00000000-0000-0000-0000-00000000a003',
    'AUDITOR',
    'ACTIVE'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, phone, status)
VALUES
(
    '00000000-0000-0000-0000-00000000a201',
    '00000000-0000-0000-0000-00000000a004',
    'Farm Editor',
    '0733000001',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000a202',
    '00000000-0000-0000-0000-00000000a005',
    'Farm Stranger',
    '0733000002',
    'ACTIVE'
);

SELECT extensions.has_function(
    'public',
    'update_own_farm',
    ARRAY['uuid', 'text', 'text', 'text', 'text', 'numeric', 'numeric', 'numeric', 'text'],
    'farm update function exists'
);

SELECT extensions.has_function(
    'public',
    'update_own_farm_crop',
    ARRAY['uuid', 'text', 'text', 'date', 'date', 'numeric', 'numeric', 'numeric'],
    'crop harvest update function exists'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a004', true);

SELECT public.register_own_farm(
    'Editor plot',
    'Dodoma',
    'Kongwa',
    'Mlali',
    1.5,
    -6.2,
    36.1
);

SELECT public.update_own_farm(
    (SELECT id FROM public.farmer_farms WHERE name = 'Editor plot'),
    'Editor plot updated',
    'Dodoma',
    'Kongwa',
    'Mlali',
    2.0,
    -6.21,
    36.11,
    'Kibaigwa'
);

SELECT extensions.is(
    (SELECT name FROM public.farmer_farms WHERE farmer_account_id = '00000000-0000-0000-0000-00000000a201'),
    'Editor plot updated',
    'A farmer can update their own farm'
);

SELECT public.add_own_farm_crop(
    (SELECT id FROM public.farmer_farms WHERE name = 'Editor plot updated'),
    'Maize',
    '2026 long rains',
    DATE '2026-03-01',
    NULL,
    NULL,
    NULL,
    NULL
);

SELECT public.update_own_farm_crop(
    (SELECT id FROM public.farmer_farm_crops WHERE crop = 'Maize' AND season = '2026 long rains'),
    'Maize',
    '2026 long rains',
    DATE '2026-03-01',
    DATE '2026-07-15',
    1800,
    900000,
    250000
);

SELECT extensions.is(
    (
        SELECT yield_kg
        FROM public.farmer_farm_crops
        WHERE farmer_account_id = '00000000-0000-0000-0000-00000000a201'
    ),
    1800::numeric,
    'A farmer can record an actual harvest on their own crop'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a005', true);

SELECT extensions.throws_ok(
    $$ SELECT public.update_own_farm(
        (SELECT id FROM public.farmer_farms LIMIT 1),
        'Stolen plot',
        'Dodoma',
        'Kongwa',
        'Mlali',
        2.0,
        NULL,
        NULL,
        NULL
    ) $$,
    '42501',
    'Farm record not found.',
    'A farmer cannot update another farmer farm'
);

SELECT extensions.throws_ok(
    $$ SELECT public.update_own_farm_crop(
        (SELECT id FROM public.farmer_farm_crops LIMIT 1),
        'Maize',
        '2026 long rains',
        DATE '2026-03-01',
        DATE '2026-07-15',
        10,
        10,
        10
    ) $$,
    '42501',
    'Crop record not found.',
    'A farmer cannot update another farmer crop harvest'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a002', true);

SELECT public.register_organisation_farmer(
    '00000000-0000-0000-0000-00000000a101',
    'Field registered farmer',
    '0733000099',
    NULL,
    'Dodoma',
    'Kongwa',
    'Mlali',
    1.2,
    'Maize'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.farmers
        WHERE organisation_id = '00000000-0000-0000-0000-00000000a101'
          AND full_name = 'Field registered farmer'
    ),
    1::bigint,
    'A field officer can register a farmer for the organisation'
);

SELECT public.record_field_capture(
    '00000000-0000-0000-0000-00000000a101',
    'visit-field-1',
    'field_visit',
    '{"note":"Observed stand"}'::jsonb,
    NOW()
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.field_captures
        WHERE client_id = 'visit-field-1'
    ),
    1::bigint,
    'A field officer can record a field visit'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.register_organisation_farmer(
        '00000000-0000-0000-0000-00000000a101',
        'Auditor farmer',
        NULL,
        NULL,
        'Dodoma',
        'Kongwa',
        'Mlali',
        1.0,
        'Maize'
    ) $$,
    '42501',
    'You are not authorised to register farmers.',
    'An auditor cannot register a farmer'
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_field_capture(
        '00000000-0000-0000-0000-00000000a101',
        'visit-auditor',
        'field_visit',
        '{}'::jsonb,
        NOW()
    ) $$,
    '42501',
    'You are not authorised to record a field capture.',
    'An auditor cannot record a field capture'
);

RESET ROLE;
SET LOCAL ROLE anon;

SELECT extensions.ok(
    NOT has_function_privilege(
        'anon',
        'public.update_own_farm(uuid,text,text,text,text,numeric,numeric,numeric,text)',
        'EXECUTE'
    ),
    'Anonymous users cannot update a farm'
);

RESET ROLE;

SELECT extensions.ok(
    (
        SELECT pg_get_constraintdef(oid)
        FROM pg_constraint
        WHERE conname = 'organisation_members_role_check'
    ) LIKE '%FIELD_OFFICER%',
    'Organisation memberships can use the field officer role'
);

SELECT * FROM extensions.finish();

ROLLBACK;
