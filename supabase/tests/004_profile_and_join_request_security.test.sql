BEGIN;

SELECT extensions.plan(21);

-- Create four isolated test users.
INSERT INTO auth.users (
    id,
    aud,
    role,
    email,
    raw_user_meta_data
)
VALUES
(
    '00000000-0000-0000-0000-00000000d001',
    'authenticated',
    'authenticated',
    'profile-admin-test@example.invalid',
    '{"full_name":"Profile Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000d002',
    'authenticated',
    'authenticated',
    'profile-member-test@example.invalid',
    '{"full_name":"Profile Member"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000d003',
    'authenticated',
    'authenticated',
    'profile-applicant-test@example.invalid',
    '{"full_name":"Profile Applicant"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000d004',
    'authenticated',
    'authenticated',
    'profile-applicant-two-test@example.invalid',
    '{"full_name":"Second Profile Applicant"}'::jsonb
);

-- Create a user belonging to a separate active organisation.

INSERT INTO auth.users (
    id, aud, role, email, raw_user_meta_data
)
VALUES (
    '00000000-0000-0000-0000-00000000d005',
    'authenticated',
    'authenticated',
    'profile-other-org-test@example.invalid',
    '{"full_name":"Other Organisation Member"}'::jsonb
);

-- Create an isolated active organisation.
INSERT INTO public.organisations (
    id,
    name,
    slug,
    status
)
VALUES (
    '00000000-0000-0000-0000-00000000d101',
    'Profile Security Test Organisation',
    'profile-security-test',
    'ACTIVE'
);

INSERT INTO public.organisations (
    id, name, slug, status
)
VALUES (
    '00000000-0000-0000-0000-00000000d102',
    'Profile Security Cross-Organisation Test',
    'profile-security-other-test',
    'ACTIVE'
);

INSERT INTO public.organisation_members (
    organisation_id, user_id, role, status
)
VALUES (
    '00000000-0000-0000-0000-00000000d102',
    '00000000-0000-0000-0000-00000000d005',
    'CREDIT_OFFICER',
    'ACTIVE'
);

-- Create an administrator who belongs only to the other organisation.
INSERT INTO auth.users (
    id, aud, role, email, raw_user_meta_data
)
VALUES (
    '00000000-0000-0000-0000-00000000d006',
    'authenticated',
    'authenticated',
    'profile-other-org-admin-test@example.invalid',
    '{"full_name":"Other Organisation Admin"}'::jsonb
);

INSERT INTO public.organisation_members (
    organisation_id, user_id, role, status
)
VALUES (
    '00000000-0000-0000-0000-00000000d102',
    '00000000-0000-0000-0000-00000000d006',
    'ORG_ADMIN',
    'ACTIVE'
);

-- Add an administrator and an ordinary member.
INSERT INTO public.organisation_members (
    organisation_id,
    user_id,
    role,
    status
)
VALUES
(
    '00000000-0000-0000-0000-00000000d101',
    '00000000-0000-0000-0000-00000000d001',
    'ORG_ADMIN',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000d101',
    '00000000-0000-0000-0000-00000000d002',
    'CREDIT_OFFICER',
    'ACTIVE'
);

-- Create two pending join requests.
INSERT INTO public.organisation_join_requests (
    id,
    organisation_id,
    user_id,
    status
)
VALUES
(
    '00000000-0000-0000-0000-00000000d201',
    '00000000-0000-0000-0000-00000000d101',
    '00000000-0000-0000-0000-00000000d003',
    'PENDING'
),
(
    '00000000-0000-0000-0000-00000000d202',
    '00000000-0000-0000-0000-00000000d101',
    '00000000-0000-0000-0000-00000000d004',
    'PENDING'
);

SET LOCAL ROLE authenticated;

-- Test organisation administrator visibility.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000d001',
    true
);

SELECT extensions.is(
    public.can_view_organisation_profile(
        '00000000-0000-0000-0000-00000000d002'
    ),
    true,
    'Administrator can view an active colleague profile'
);

SELECT extensions.is(
    public.can_view_organisation_profile(
        '00000000-0000-0000-0000-00000000d003'
    ),
    true,
    'Administrator can view a pending applicant profile'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.organisation_join_requests),
    2::bigint,
    'Administrator can see all requests in their organisation'
);

-- Test ordinary member restrictions.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000d002',
    true
);

SELECT extensions.is(
    public.can_view_organisation_profile(
        '00000000-0000-0000-0000-00000000d003'
    ),
    false,
    'Ordinary member cannot view a pending applicant profile'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.organisation_join_requests),
    0::bigint,
    'Ordinary member cannot see other users join requests'
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_organisation_join_request(
        '00000000-0000-0000-0000-00000000d201',
        'APPROVED',
        'CREDIT_OFFICER'
    ) $$,
    '42501',
    'Only an active organisation administrator can review requests.',
    'Ordinary member cannot approve a join request'
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_organisation_join_request(
        '00000000-0000-0000-0000-00000000d202',
        'REJECTED',
        'CREDIT_OFFICER'
    ) $$,
    '42501',
    'Only an active organisation administrator can review requests.',
    'Ordinary member cannot reject a join request'
);

-- An administrator of another organisation cannot review these requests.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000d006',
    true
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_organisation_join_request(
        '00000000-0000-0000-0000-00000000d201',
        'APPROVED',
        'CREDIT_OFFICER'
    ) $$,
    '42501',
    'Only an active organisation administrator can review requests.',
    'Administrator of another organisation cannot approve this request'
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_organisation_join_request(
        '00000000-0000-0000-0000-00000000d202',
        'REJECTED',
        'CREDIT_OFFICER'
    ) $$,
    '42501',
    'Only an active organisation administrator can review requests.',
    'Administrator of another organisation cannot reject this request'
);

-- Confirm neither denied action changed the requests.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000d001',
    true
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_join_requests
        WHERE status = 'PENDING'
    ),
    2::bigint,
    'Cross-organisation review attempts leave both requests pending'
);

-- Test applicant self-visibility.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000d003',
    true
);

SELECT extensions.is(
    (SELECT count(*) FROM public.organisation_join_requests),
    1::bigint,
    'Applicant can see their own join request'
);

SELECT extensions.is(
    public.can_view_organisation_profile(
        '00000000-0000-0000-0000-00000000d001'
    ),
    false,
    'Applicant cannot view administrator profile before approval'
);

-- Verify that join requests always use the authenticated caller's identity.

SELECT extensions.is(
    (
        SELECT user_id = auth.uid()
        FROM public.organisation_join_requests
        WHERE id = public.request_organisation_access(
            'profile-security-test'
        )
    ),
    true,
    'Join request is tied to the authenticated applicant'
);

-- An active member of another organisation must remain invisible.

SELECT extensions.is(
    public.can_view_organisation_profile(
        '00000000-0000-0000-0000-00000000d005'
    ),
    false,
    'Applicant cannot view profiles in an unrelated active organisation'
);

-- Test approval and rejection as the administrator.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000d001',
    true
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_organisation_join_request(
        '00000000-0000-0000-0000-00000000d201',
        'APPROVED',
        'ORG_ADMIN'
    ) $$,
    'P0001',
    'Invalid membership role.',
    'Administrator cannot grant ORG_ADMIN through join-request approval'
);

SELECT extensions.is(
    (
        SELECT status = 'PENDING'
        FROM public.organisation_join_requests
        WHERE id = '00000000-0000-0000-0000-00000000d201'
    ),
    true,
    'Invalid role approval leaves the join request pending'
);

SELECT extensions.is(
    public.review_organisation_join_request(
        '00000000-0000-0000-0000-00000000d201',
        'APPROVED',
        'CREDIT_OFFICER'
    ),
    'APPROVED'::text,
    'Administrator can approve a pending join request'
);

SELECT extensions.is(
    public.review_organisation_join_request(
        '00000000-0000-0000-0000-00000000d202',
        'REJECTED',
        'CREDIT_OFFICER'
    ),
    'REJECTED'::text,
    'Administrator can reject a pending join request'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_join_requests
        WHERE id = '00000000-0000-0000-0000-00000000d202'
          AND status = 'REJECTED'
          AND reviewed_by = '00000000-0000-0000-0000-00000000d001'
    ),
    1::bigint,
    'Rejected request records its decision and reviewing administrator'
);

-- Verify the approved applicant's new access.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000d003',
    true
);

SELECT extensions.is(
    public.has_active_org_membership(
        '00000000-0000-0000-0000-00000000d101'
    ),
    true,
    'Approved applicant receives active organisation membership'
);

SELECT extensions.is(
    public.can_view_organisation_profile(
        '00000000-0000-0000-0000-00000000d001'
    ),
    true,
    'Approved applicant can view an active colleague profile'
);

SELECT * FROM extensions.finish();

ROLLBACK;
