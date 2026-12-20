BEGIN;

SELECT extensions.plan(11);

-- Create three isolated test users.
INSERT INTO auth.users (
    id,
    aud,
    role,
    email,
    raw_user_meta_data
)
VALUES
(
    '00000000-0000-0000-0000-00000000c001',
    'authenticated',
    'authenticated',
    'credit-officer-test@example.invalid',
    '{"full_name":"Credit Officer Test"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c002',
    'authenticated',
    'authenticated',
    'suspended-member-test@example.invalid',
    '{"full_name":"Suspended Member Test"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000c003',
    'authenticated',
    'authenticated',
    'inactive-org-member-test@example.invalid',
    '{"full_name":"Inactive Organisation Member"}'::jsonb
);

-- Create one active and one suspended organisation.
INSERT INTO public.organisations (id, name, slug, status)
VALUES
(
    '00000000-0000-0000-0000-00000000c101',
    'Membership Test Organisation',
    'membership-permissions-test',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000c102',
    'Inactive Test Organisation',
    'inactive-membership-test',
    'SUSPENDED'
);

-- Create memberships with different permission states.
INSERT INTO public.organisation_members (
    organisation_id,
    user_id,
    role,
    status
)
VALUES
(
    '00000000-0000-0000-0000-00000000c101',
    '00000000-0000-0000-0000-00000000c001',
    'CREDIT_OFFICER',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000c101',
    '00000000-0000-0000-0000-00000000c002',
    'ORG_ADMIN',
    'SUSPENDED'
),
(
    '00000000-0000-0000-0000-00000000c102',
    '00000000-0000-0000-0000-00000000c003',
    'ORG_ADMIN',
    'ACTIVE'
);

-- Add one farmer to each organisation.
INSERT INTO public.farmers (
    farmer_code,
    full_name,
    region,
    organisation_id
)
VALUES
(
    'TEST-MEMBERSHIP-A',
    'Active Organisation Farmer',
    'Mbeya',
    '00000000-0000-0000-0000-00000000c101'
),
(
    'TEST-MEMBERSHIP-B',
    'Inactive Organisation Farmer',
    'Geita',
    '00000000-0000-0000-0000-00000000c102'
);

SET LOCAL ROLE authenticated;

-- Test the active credit officer.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000c001',
    true
);

SELECT extensions.is(
    public.has_active_org_membership(
        '00000000-0000-0000-0000-00000000c101'
    ),
    true,
    'Active credit officer has organisation access'
);

SELECT extensions.is(
    public.has_org_role(
        '00000000-0000-0000-0000-00000000c101',
        ARRAY['CREDIT_OFFICER']
    ),
    true,
    'Credit officer has credit officer permissions'
);

SELECT extensions.is(
    public.has_org_role(
        '00000000-0000-0000-0000-00000000c101',
        ARRAY['ORG_ADMIN']
    ),
    false,
    'Credit officer does not have administrator permissions'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmers),
    1::bigint,
    'Active credit officer sees only active organisation farmers'
);

SELECT extensions.is(
    public.can_view_organisation_profile(
        '00000000-0000-0000-0000-00000000c002'
    ),
    false,
    'Active member cannot view suspended member profile'
);

SELECT extensions.is(
    public.can_view_organisation_profile(
        '00000000-0000-0000-0000-00000000c003'
    ),
    false,
    'Member cannot view unrelated inactive organisation profile'
);

-- Test the suspended member.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000c002',
    true
);

SELECT extensions.is(
    public.has_active_org_membership(
        '00000000-0000-0000-0000-00000000c101'
    ),
    false,
    'Suspended member has no active organisation access'
);

SELECT extensions.is(
    public.has_org_role(
        '00000000-0000-0000-0000-00000000c101',
        ARRAY['ORG_ADMIN']
    ),
    false,
    'Suspended administrator has no administrator permissions'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmers),
    0::bigint,
    'Suspended member cannot see organisation farmers'
);

-- Test the active member of an inactive organisation.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000c003',
    true
);

SELECT extensions.is(
    public.has_active_org_membership(
        '00000000-0000-0000-0000-00000000c102'
    ),
    false,
    'Active membership in suspended organisation grants no access'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmers),
    0::bigint,
    'Member of suspended organisation cannot see farmers'
);

SELECT * FROM extensions.finish();

ROLLBACK;
