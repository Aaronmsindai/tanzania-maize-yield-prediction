BEGIN;

SELECT extensions.plan(12);

INSERT INTO auth.users (
    id, aud, role, email, raw_user_meta_data
)
VALUES
(
    '00000000-0000-0000-0000-00000000a701',
    'authenticated', 'authenticated',
    'stage1-applicant@example.invalid',
    '{"full_name":"Stage One Applicant"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a702',
    'authenticated', 'authenticated',
    'stage1-admin@example.invalid',
    '{"full_name":"Stage One Platform Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000a703',
    'authenticated', 'authenticated',
    'stage1-lender@example.invalid',
    '{"full_name":"Stage One Lender"}'::jsonb
);

INSERT INTO public.platform_admins (user_id)
VALUES ('00000000-0000-0000-0000-00000000a702');

INSERT INTO public.organisations (id, name, slug, status)
VALUES (
    '00000000-0000-0000-0000-00000000a711',
    'Stage One Lender Organisation',
    'stage-one-lender-org',
    'ACTIVE'
);

INSERT INTO public.organisation_members (
    organisation_id, user_id, role, status
)
VALUES (
    '00000000-0000-0000-0000-00000000a711',
    '00000000-0000-0000-0000-00000000a703',
    'ORG_ADMIN',
    'ACTIVE'
);

INSERT INTO public.farmers (
    farmer_code, full_name, region, organisation_id
)
VALUES (
    'STAGE1-FARMER-001',
    'Isolated Farmer',
    'Mbeya',
    '00000000-0000-0000-0000-00000000a711'
);

SET LOCAL ROLE authenticated;

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000a701',
    true
);

SELECT public.submit_organisation_application(
    'Stage One Applicant Organisation',
    'stage-one-applicant-org',
    'Tanzania'
);

SELECT extensions.is(
    (
        SELECT is_platform_admin
        FROM public.get_account_routing_snapshot()
    ),
    false,
    'Applicant routing snapshot is not a platform administrator'
);

SELECT extensions.is(
    (
        SELECT organisation_application_status
        FROM public.get_account_routing_snapshot()
    ),
    'PENDING',
    'Applicant routing snapshot reports a pending organisation application'
);

SELECT extensions.throws_ok(
    $$ SELECT * FROM public.list_organisation_applications_for_review() $$,
    '42501',
    'Platform administrator permission required.',
    'Ordinary applicants cannot list organisation applications for review'
);

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000a703',
    true
);

SELECT extensions.is(
    (
        SELECT has_active_organisation_membership
        FROM public.get_account_routing_snapshot()
    ),
    true,
    'Lender staff routing snapshot reports active organisation membership'
);

SELECT extensions.throws_ok(
    $$ SELECT * FROM public.list_organisation_applications_for_review() $$,
    '42501',
    'Platform administrator permission required.',
    'Lender staff cannot list organisation applications for review'
);

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000a702',
    true
);

SELECT extensions.is(
    (
        SELECT is_platform_admin
        FROM public.get_account_routing_snapshot()
    ),
    true,
    'Platform administrator routing snapshot is recognised'
);

SELECT extensions.ok(
    (
        SELECT count(*)
        FROM public.list_organisation_applications_for_review()
        WHERE proposed_slug = 'stage-one-applicant-org'
    ) = 1,
    'Platform administrator can list organisation applications for review'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.farmers
        WHERE farmer_code = 'STAGE1-FARMER-001'
    ),
    0::bigint,
    'Platform administrator cannot read lender farmer records without membership'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.loan_applications
    ),
    0::bigint,
    'Platform administrator cannot read lender loan applications without membership'
);

SELECT extensions.is(
    has_table_privilege(
        'authenticated', 'public.platform_admins', 'SELECT'
    ),
    false,
    'Authenticated users cannot read the platform administrator registry'
);

SELECT set_config(
    'request.jwt.claim.sub',
    '',
    true
);

SELECT extensions.throws_ok(
    $$ SELECT * FROM public.get_account_routing_snapshot() $$,
    '42501',
    'Authentication required.',
    'Unauthenticated users cannot load an account routing snapshot'
);

SELECT extensions.is(
    has_function_privilege(
        'authenticated',
        'public.create_organisation_for_current_user(text,text,text)',
        'EXECUTE'
    ),
    false,
    'The old self-service organisation creation path remains disabled'
);

SELECT * FROM extensions.finish();

ROLLBACK;
