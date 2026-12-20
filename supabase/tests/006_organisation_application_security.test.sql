BEGIN;

SELECT extensions.plan(29);

-- ============================================================
-- 1. Isolated applicants and trusted platform administrator
-- ============================================================

INSERT INTO auth.users (
    id, aud, role, email, raw_user_meta_data
)
VALUES
(
    '00000000-0000-0000-0000-00000000f001',
    'authenticated', 'authenticated',
    'org-applicant-one@example.invalid',
    '{"full_name":"Organisation Applicant One"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000f002',
    'authenticated', 'authenticated',
    'org-applicant-two@example.invalid',
    '{"full_name":"Organisation Applicant Two"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000f003',
    'authenticated', 'authenticated',
    'platform-admin-test@example.invalid',
    '{"full_name":"Platform Administrator"}'::jsonb
);

-- This fixture is provisioned as the database owner, not by a client.
INSERT INTO public.platform_admins (user_id)
VALUES ('00000000-0000-0000-0000-00000000f003');

-- ============================================================
-- 2. Schema and privilege boundaries
-- ============================================================

SELECT extensions.ok(
    to_regclass('public.platform_admins') IS NOT NULL,
    'Platform administrator registry exists'
);

SELECT extensions.ok(
    (
        SELECT relrowsecurity
        FROM pg_class
        WHERE oid = 'public.platform_admins'::regclass
    ),
    'Platform administrator registry has row-level security enabled'
);

SELECT extensions.is(
    has_table_privilege(
        'authenticated', 'public.platform_admins', 'INSERT'
    ),
    false,
    'Authenticated users cannot insert platform administrators'
);

SELECT extensions.is(
    has_table_privilege(
        'authenticated', 'public.platform_admins', 'UPDATE'
    ),
    false,
    'Authenticated users cannot update platform administrators'
);

SELECT extensions.is(
    has_table_privilege(
        'authenticated', 'public.platform_admins', 'DELETE'
    ),
    false,
    'Authenticated users cannot delete platform administrators'
);

SELECT extensions.is(
    has_table_privilege(
        'authenticated', 'public.organisation_applications', 'INSERT'
    ),
    false,
    'Authenticated users cannot directly insert organisation applications'
);

SELECT extensions.is(
    has_table_privilege(
        'authenticated', 'public.organisation_applications', 'UPDATE'
    ),
    false,
    'Authenticated users cannot directly update organisation applications'
);

SELECT extensions.is(
    has_table_privilege(
        'authenticated', 'public.organisation_applications', 'DELETE'
    ),
    false,
    'Authenticated users cannot directly delete organisation applications'
);

SELECT extensions.is(
    has_function_privilege(
        'authenticated',
        'public.create_organisation_for_current_user(text,text,text)',
        'EXECUTE'
    ),
    false,
    'The legacy self-service organisation creation function is inaccessible'
);

SET LOCAL ROLE authenticated;

-- ============================================================
-- 3. Applicant submission and row-level isolation
-- ============================================================

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000f001',
    true
);

SELECT extensions.is(
    public.is_platform_admin(),
    false,
    'An ordinary applicant is not a platform administrator'
);

SELECT public.submit_organisation_application(
    'Organisation Application Test One',
    'org-application-test-one',
    'Tanzania'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_applications
        WHERE applicant_user_id = auth.uid()
    ),
    1::bigint,
    'Applicant can see their own submitted application'
);

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000f002',
    true
);

SELECT public.submit_organisation_application(
    'Organisation Application Test Two',
    'org-application-test-two',
    'Tanzania'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_applications
        WHERE applicant_user_id = auth.uid()
    ),
    1::bigint,
    'Second applicant can see their own application'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_applications
        WHERE proposed_slug = 'org-application-test-one'
    ),
    0::bigint,
    'Second applicant cannot see another applicant application'
);

-- ============================================================
-- 4. Ordinary users cannot review organisation applications
-- ============================================================

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000f001',
    true
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_organisation_application(
        (
            SELECT id
            FROM public.organisation_applications
            WHERE proposed_slug = 'org-application-test-one'
        ),
        'APPROVED'
    ) $$,
    '42501',
    'Platform administrator permission required.',
    'Ordinary applicant cannot approve an organisation application'
);

-- ============================================================
-- 5. Platform administrator review and decision validation
-- ============================================================

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000f003',
    true
);

SELECT extensions.is(
    public.is_platform_admin(),
    true,
    'Provisioned platform administrator is recognised'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_applications
    ),
    2::bigint,
    'Platform administrator can see all submitted applications'
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_organisation_application(
        (
            SELECT id
            FROM public.organisation_applications
            WHERE proposed_slug = 'org-application-test-one'
        ),
        NULL
    ) $$,
    'P0001',
    'Decision must be APPROVED or REJECTED.',
    'Platform administrator cannot submit a NULL review decision'
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_organisation_application(
        (
            SELECT id
            FROM public.organisation_applications
            WHERE proposed_slug = 'org-application-test-one'
        ),
        'PENDING'
    ) $$,
    'P0001',
    'Decision must be APPROVED or REJECTED.',
    'Platform administrator cannot submit an unsupported review decision'
);

-- ============================================================
-- 6. Approval creates the organisation and its first ORG_ADMIN
-- ============================================================

SELECT extensions.is(
    public.review_organisation_application(
        (
            SELECT id
            FROM public.organisation_applications
            WHERE proposed_slug = 'org-application-test-one'
        ),
        'APPROVED'
    ),
    'APPROVED'::text,
    'Platform administrator can approve a pending application'
);

-- Inspect persisted tenant records as the database owner because
-- platform-admin status does not grant organisation-member visibility.
RESET ROLE;

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisations
        WHERE slug = 'org-application-test-one'
          AND status = 'ACTIVE'
    ),
    1::bigint,
    'Approval creates exactly one active organisation'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_members om
        JOIN public.organisations o
          ON o.id = om.organisation_id
        WHERE o.slug = 'org-application-test-one'
          AND om.user_id = '00000000-0000-0000-0000-00000000f001'
          AND om.role = 'ORG_ADMIN'
          AND om.status = 'ACTIVE'
    ),
    1::bigint,
    'Approval grants the applicant the first active ORG_ADMIN membership'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_applications
        WHERE proposed_slug = 'org-application-test-one'
          AND status = 'APPROVED'
          AND reviewed_by = '00000000-0000-0000-0000-00000000f003'
          AND reviewed_at IS NOT NULL
          AND organisation_id IS NOT NULL
    ),
    1::bigint,
    'Approved application records its reviewer and created organisation'
);

-- Restore authenticated context for the next review operation.
SET LOCAL ROLE authenticated;

-- ============================================================
-- 7. Rejection creates neither an organisation nor membership
-- ============================================================

SELECT extensions.is(
    public.review_organisation_application(
        (
            SELECT id
            FROM public.organisation_applications
            WHERE proposed_slug = 'org-application-test-two'
        ),
        'REJECTED'
    ),
    'REJECTED'::text,
    'Platform administrator can reject a pending application'
);

-- Inspect persisted rejection records as the database owner.
RESET ROLE;

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_applications
        WHERE proposed_slug = 'org-application-test-two'
          AND status = 'REJECTED'
          AND reviewed_by = '00000000-0000-0000-0000-00000000f003'
          AND reviewed_at IS NOT NULL
          AND organisation_id IS NULL
    ),
    1::bigint,
    'Rejected application records its reviewer without an organisation'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisations
        WHERE slug = 'org-application-test-two'
    ),
    0::bigint,
    'Rejected application does not create an organisation'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_members
        WHERE user_id = '00000000-0000-0000-0000-00000000f002'
          AND role = 'ORG_ADMIN'
    ),
    0::bigint,
    'Rejected applicant receives no ORG_ADMIN membership'
);

-- Restore authenticated context for the applicant resubmission test.
SET LOCAL ROLE authenticated;

-- ============================================================
-- 8. A rejected applicant can submit a new application
-- ============================================================

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000f002',
    true
);

SELECT extensions.ok(
    public.submit_organisation_application(
        'Organisation Application Test Two Retry',
        'org-application-test-two-retry',
        'Tanzania'
    ) IS NOT NULL,
    'Applicant can submit a new application after rejection'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.organisation_applications
        WHERE applicant_user_id = auth.uid()
          AND status = 'PENDING'
    ),
    1::bigint,
    'Resubmission creates one new pending application'
);

-- ============================================================
-- 9. Unauthenticated submission is rejected
-- ============================================================

SELECT set_config(
    'request.jwt.claim.sub',
    '',
    true
);

SELECT extensions.throws_ok(
    $$ SELECT public.submit_organisation_application(
        'Unauthenticated Organisation',
        'unauthenticated-org-test',
        'Tanzania'
    ) $$,
    '42501',
    'Authentication required.',
    'Unauthenticated users cannot submit organisation applications'
);

SELECT * FROM extensions.finish();

ROLLBACK;
