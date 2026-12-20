BEGIN;

SELECT extensions.plan(13);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000a001',
    'authenticated', 'authenticated',
    'profile-admin@example.invalid',
    '{"full_name":"Profile Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a002',
    'authenticated', 'authenticated',
    'profile-farmer@example.invalid',
    '{"full_name":"Profile Farmer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a003',
    'authenticated', 'authenticated',
    'profile-field@example.invalid',
    '{"full_name":"Profile Field"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a004',
    'authenticated', 'authenticated',
    'profile-outsider@example.invalid',
    '{"full_name":"Profile Outsider"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, country, status)
VALUES
(
    '00000000-0000-0000-0000-00000000a101',
    'Profile Organisation',
    'profile-org',
    'Tanzania',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000a102',
    'Other Profile Organisation',
    'other-profile-org',
    'Tanzania',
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
    '00000000-0000-0000-0000-00000000a003',
    'FIELD_OFFICER',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000a102',
    '00000000-0000-0000-0000-00000000a004',
    'ORG_ADMIN',
    'ACTIVE'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, phone, status)
VALUES (
    '00000000-0000-0000-0000-00000000a201',
    '00000000-0000-0000-0000-00000000a002',
    'Profile Farmer',
    '0755000101',
    'ACTIVE'
);

INSERT INTO public.farmers (
    farmer_code, full_name, region, farm_size_ha, primary_crop, status, organisation_id, phone
)
VALUES
(
    'PROFILE-FARMER-001',
    'Profile Farmer Record',
    'Dodoma',
    2.0,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000a101',
    '0755000101'
),
(
    'PROFILE-FARMER-002',
    'Second Profile Farmer Record',
    'Dodoma',
    1.5,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000a101',
    '0755000101'
);

SELECT extensions.is(
    (SELECT status FROM public.notification_delivery_channels WHERE id = 'email-unconfigured'),
    'UNCONFIGURED',
    'Email delivery remains unconfigured'
);

SELECT extensions.is(
    (SELECT status FROM public.notification_delivery_channels WHERE id = 'in-app'),
    'ACTIVE',
    'In-app notices remain the active delivery channel'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a002', true);

SELECT public.save_own_farmer_notification_preferences(TRUE, TRUE, FALSE);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a001', true);

SELECT public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'PROFILE-FARMER-001'),
    '0755000101',
    72
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT COUNT(*)::INTEGER
        FROM public.farmer_notifications
        WHERE farmer_account_id = '00000000-0000-0000-0000-00000000a201'
          AND title = 'Lender invitation'
    ),
    0,
    'An invitation notice is withheld when the farmer turned invitation updates off'
);

SELECT extensions.is(
    (
        SELECT COUNT(*)::INTEGER
        FROM public.farmer_link_invitations
        WHERE organisation_farmer_id = (SELECT id FROM public.farmers WHERE farmer_code = 'PROFILE-FARMER-001')
          AND status = 'PENDING'
    ),
    1,
    'The invitation is still created when the farmer turned invitation notices off'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a002', true);

SELECT public.save_own_farmer_notification_preferences(TRUE, TRUE, TRUE);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a001', true);

SELECT public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'PROFILE-FARMER-002'),
    '0755000101',
    72
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT COUNT(*)::INTEGER
        FROM public.farmer_notifications
        WHERE farmer_account_id = '00000000-0000-0000-0000-00000000a201'
          AND title = 'Lender invitation'
    ),
    1,
    'An invitation notice is stored when the farmer wants invitation updates'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a001', true);

SELECT extensions.lives_ok(
    $$ SELECT public.update_organisation_profile(
        '00000000-0000-0000-0000-00000000a101',
        'Updated Profile Organisation',
        'Tanzania'
    ) $$,
    'An organisation administrator can update the organisation profile'
);

RESET ROLE;

SELECT extensions.is(
    (SELECT name FROM public.organisations WHERE id = '00000000-0000-0000-0000-00000000a101'),
    'Updated Profile Organisation',
    'The organisation name is updated'
);

SELECT extensions.is(
    (SELECT slug FROM public.organisations WHERE id = '00000000-0000-0000-0000-00000000a101'),
    'profile-org',
    'The organisation slug stays unchanged'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a001', true);

SELECT extensions.throws_ok(
    $$ SELECT public.update_organisation_profile(
        '00000000-0000-0000-0000-00000000a101',
        'A',
        'Tanzania'
    ) $$,
    'P0001',
    'Enter an organisation name between 2 and 120 characters.',
    'An organisation name that is too short is rejected'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.update_organisation_profile(
        '00000000-0000-0000-0000-00000000a101',
        'Field Officer Rename',
        'Tanzania'
    ) $$,
    '42501',
    'Only an organisation administrator can update the organisation profile.',
    'A field officer cannot update the organisation profile'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a004', true);

SELECT extensions.throws_ok(
    $$ SELECT public.update_organisation_profile(
        '00000000-0000-0000-0000-00000000a101',
        'Outsider Rename',
        'Tanzania'
    ) $$,
    '42501',
    'Only an organisation administrator can update the organisation profile.',
    'An outsider cannot update another organisation profile'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a002', true);

SELECT extensions.throws_ok(
    $$ SELECT public.update_organisation_profile(
        '00000000-0000-0000-0000-00000000a101',
        'Farmer Rename',
        'Tanzania'
    ) $$,
    '42501',
    'Only an organisation administrator can update the organisation profile.',
    'A farmer cannot update an organisation profile'
);

SELECT extensions.throws_ok(
    $$ INSERT INTO public.billing_webhook_events (
        provider, provider_event_id, payload_sha256, status
    ) VALUES (
        'unconfigured',
        'evt-1',
        'abc',
        'RECORDED'
    ) $$,
    '42501',
    NULL,
    'An authenticated user cannot insert a billing webhook event'
);

SELECT * FROM extensions.finish();

ROLLBACK;
