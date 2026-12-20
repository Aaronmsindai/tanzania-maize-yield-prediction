BEGIN;

SELECT extensions.plan(15);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000c001',
    'authenticated', 'authenticated',
    'staff-admin@example.invalid',
    '{"full_name":"Staff Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c002',
    'authenticated', 'authenticated',
    'staff-officer@example.invalid',
    '{"full_name":"Staff Officer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c003',
    'authenticated', 'authenticated',
    'staff-invitee@example.invalid',
    '{"full_name":"Staff Invitee"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c004',
    'authenticated', 'authenticated',
    'staff-farmer@example.invalid',
    '{"full_name":"Staff Farmer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c005',
    'authenticated', 'authenticated',
    'staff-other-admin@example.invalid',
    '{"full_name":"Other Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c006',
    'authenticated', 'authenticated',
    'staff-wrong@example.invalid',
    '{"full_name":"Wrong Invitee"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES
(
    '00000000-0000-0000-0000-00000000c101',
    'Staff Organisation',
    'staff-org',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000c102',
    'Other Staff Organisation',
    'other-staff-org',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES
(
    '00000000-0000-0000-0000-00000000c101',
    '00000000-0000-0000-0000-00000000c001',
    'ORG_ADMIN',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000c101',
    '00000000-0000-0000-0000-00000000c002',
    'FIELD_OFFICER',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000c102',
    '00000000-0000-0000-0000-00000000c005',
    'ORG_ADMIN',
    'ACTIVE'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, phone, status)
VALUES (
    '00000000-0000-0000-0000-00000000c201',
    '00000000-0000-0000-0000-00000000c004',
    'Staff Farmer',
    '0755000001',
    'ACTIVE'
);

INSERT INTO public.farmers (
    farmer_code, full_name, region, farm_size_ha, primary_crop, status, organisation_id, phone
)
VALUES (
    'STAFF-FARMER-001',
    'Reminder Farmer',
    'Dodoma',
    2.0,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000c101',
    '0755000001'
);

INSERT INTO public.farmer_organisation_links (
    farmer_account_id, organisation_id, organisation_farmer_id, status
)
SELECT
    '00000000-0000-0000-0000-00000000c201',
    '00000000-0000-0000-0000-00000000c101',
    id,
    'ACTIVE'
FROM public.farmers
WHERE farmer_code = 'STAFF-FARMER-001';

INSERT INTO public.loan_applications (
    organisation_id, farmer_id, date, region, loan_amount, workflow_status
)
SELECT
    '00000000-0000-0000-0000-00000000c101',
    id,
    NOW()::TEXT,
    'Dodoma',
    100000,
    'APPROVED'
FROM public.farmers
WHERE farmer_code = 'STAFF-FARMER-001';

INSERT INTO public.loans (
    application_id, farmer_id, principal, interest_rate, total_repayment,
    repayment_plan, start_date, status, organisation_id
)
SELECT
    application.id,
    application.farmer_id,
    100000,
    12,
    106000,
    'Seasonal',
    CURRENT_DATE,
    'ACTIVE',
    application.organisation_id
FROM public.loan_applications application
WHERE application.organisation_id = '00000000-0000-0000-0000-00000000c101';

INSERT INTO public.repayment_schedule (
    loan_id, installment_no, due_date, amount_due, amount_paid, status, organisation_id
)
SELECT
    loan.id,
    1,
    CURRENT_DATE + 2,
    53000,
    0,
    'PENDING',
    loan.organisation_id
FROM public.loans loan
WHERE loan.organisation_id = '00000000-0000-0000-0000-00000000c101';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', true);

SELECT extensions.lives_ok(
    $$ SELECT public.create_organisation_staff_invitation(
        '00000000-0000-0000-0000-00000000c101',
        'staff-invitee@example.invalid',
        'CREDIT_OFFICER',
        72
    ) $$,
    'An organisation administrator can invite staff'
);

SELECT extensions.throws_ok(
    $$ SELECT public.create_organisation_staff_invitation(
        '00000000-0000-0000-0000-00000000c101',
        'staff-farmer@example.invalid',
        'AUDITOR',
        72
    ) $$,
    'P0001',
    'A farmer account cannot be invited as organisation staff.',
    'A farmer account cannot be invited as organisation staff'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', true);

SELECT extensions.throws_ok(
    $$ SELECT public.create_organisation_staff_invitation(
        '00000000-0000-0000-0000-00000000c101',
        'another-officer@example.invalid',
        'AUDITOR',
        72
    ) $$,
    '42501',
    'Only an organisation administrator can invite staff.',
    'A field officer cannot invite organisation staff'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c005', true);

SELECT extensions.throws_ok(
    $$ SELECT * FROM public.list_organisation_staff_invitations(
        '00000000-0000-0000-0000-00000000c101'
    ) $$,
    '42501',
    'Only an organisation administrator can list staff invitations.',
    'Another organisation cannot list staff invitations'
);

RESET ROLE;

CREATE TEMP TABLE staff_invitation_fixture AS
SELECT id
FROM public.organisation_staff_invitations
WHERE invited_email = 'staff-invitee@example.invalid';

GRANT SELECT ON staff_invitation_fixture TO authenticated;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c006', true);

SELECT extensions.throws_ok(
    $$ SELECT public.respond_to_staff_invitation(
        (SELECT id FROM staff_invitation_fixture),
        'ACCEPTED',
        NULL
    ) $$,
    '42501',
    'This staff invitation was not issued to your account.',
    'A different account cannot accept another person''s staff invitation'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c004', true);

SELECT extensions.throws_ok(
    $$ SELECT public.respond_to_staff_invitation(
        (SELECT id FROM staff_invitation_fixture),
        'ACCEPTED',
        NULL
    ) $$,
    '42501',
    'This staff invitation was not issued to your account.',
    'A farmer account cannot accept a staff invitation issued to someone else'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c003', true);

SELECT public.respond_to_staff_invitation(
    (
        SELECT invitation_id
        FROM public.list_my_staff_invitations()
    ),
    'ACCEPTED',
    NULL
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT role
        FROM public.organisation_members
        WHERE organisation_id = '00000000-0000-0000-0000-00000000c101'
          AND user_id = '00000000-0000-0000-0000-00000000c003'
          AND status = 'ACTIVE'
    ),
    'CREDIT_OFFICER',
    'The invited account becomes an active organisation member after accepting'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c002', true);

SELECT extensions.is(
    public.register_organisation_farmer_capture(
        '00000000-0000-0000-0000-00000000c101',
        'offline-farmer-001',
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
        '00000000-0000-0000-0000-00000000c101',
        'offline-farmer-001',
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
        WHERE organisation_id = '00000000-0000-0000-0000-00000000c101'
          AND full_name = 'Offline Farmer'
    ),
    1::bigint,
    'An offline farmer registration retry does not create a duplicate farmer'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', true);

SELECT extensions.is(
    public.create_repayment_reminders('00000000-0000-0000-0000-00000000c101'),
    1,
    'An administrator can create a repayment reminder for a due instalment'
);

SELECT extensions.is(
    public.create_repayment_reminders('00000000-0000-0000-0000-00000000c101'),
    0,
    'Repeating repayment reminders on the same day does not create duplicates'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c004', true);

SELECT extensions.ok(
    EXISTS (
        SELECT 1
        FROM public.farmer_notifications
        WHERE farmer_account_id = '00000000-0000-0000-0000-00000000c201'
          AND title = 'Repayment reminder'
    ),
    'A linked farmer receives the repayment reminder'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.organisation_notifications),
    0::bigint,
    'A farmer cannot read organisation staff notifications'
);

SELECT extensions.ok(
    NOT EXISTS (
        SELECT 1
        FROM public.agricultural_context_observations
    ),
    'No external agricultural observations are invented while sources stay unconfigured'
);

SELECT extensions.ok(
    NOT has_function_privilege(
        'anon',
        'public.create_organisation_staff_invitation(uuid,text,text,integer)',
        'EXECUTE'
    ),
    'Anonymous users cannot create staff invitations'
);

SELECT * FROM extensions.finish();

ROLLBACK;
