BEGIN;

SELECT extensions.plan(10);

-- Create two isolated test users.
INSERT INTO auth.users (
    id,
    aud,
    role,
    email,
    raw_user_meta_data
)
VALUES
(
    '00000000-0000-0000-0000-00000000a001',
    'authenticated',
    'authenticated',
    'tenant-a-test@example.invalid',
    '{"full_name":"Tenant A Test"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000b001',
    'authenticated',
    'authenticated',
    'tenant-b-test@example.invalid',
    '{"full_name":"Tenant B Test"}'::jsonb
);

-- Create two separate organisations.
INSERT INTO public.organisations (id, name, slug)
VALUES
(
    '00000000-0000-0000-0000-00000000a101',
    'Tenant A Test Organisation',
    'tenant-a-isolation-test'
),
(
    '00000000-0000-0000-0000-00000000b101',
    'Tenant B Test Organisation',
    'tenant-b-isolation-test'
);

-- Give each user membership in only their own organisation.
INSERT INTO public.organisation_members (
    organisation_id,
    user_id,
    role,
    status
)
VALUES
(
    '00000000-0000-0000-0000-00000000a101',
    '00000000-0000-0000-0000-00000000a001',
    'ORG_ADMIN',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000b101',
    '00000000-0000-0000-0000-00000000b001',
    'ORG_ADMIN',
    'ACTIVE'
);

-- Create one farmer in each organisation.
INSERT INTO public.farmers (
    farmer_code,
    full_name,
    region,
    organisation_id
)
VALUES
(
    'TEST-TENANT-A-001',
    'Tenant A Farmer',
    'Mbeya',
    '00000000-0000-0000-0000-00000000a101'
),
(
    'TEST-TENANT-B-001',
    'Tenant B Farmer',
    'Geita',
    '00000000-0000-0000-0000-00000000b101'
);

-- Authenticate as Tenant A.
SET LOCAL ROLE authenticated;

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000a001',
    true
);

SELECT extensions.is(
    public.has_active_org_membership(
        '00000000-0000-0000-0000-00000000a101'
    ),
    true,
    'Tenant A has active membership in Organisation A'
);

SELECT extensions.is(
    public.has_active_org_membership(
        '00000000-0000-0000-0000-00000000b101'
    ),
    false,
    'Tenant A has no membership in Organisation B'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmers),
    1::bigint,
    'Tenant A can see exactly its own farmer'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmers
     WHERE farmer_code = 'TEST-TENANT-B-001'),
    0::bigint,
    'Tenant A cannot see Tenant B farmer'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.organisations),
    1::bigint,
    'Tenant A can see only its own organisation'
);

-- Switch authentication context to Tenant B.
SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000b001',
    true
);

SELECT extensions.is(
    public.has_active_org_membership(
        '00000000-0000-0000-0000-00000000b101'
    ),
    true,
    'Tenant B has active membership in Organisation B'
);

SELECT extensions.is(
    public.has_active_org_membership(
        '00000000-0000-0000-0000-00000000a101'
    ),
    false,
    'Tenant B has no membership in Organisation A'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmers),
    1::bigint,
    'Tenant B can see exactly its own farmer'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmers
     WHERE farmer_code = 'TEST-TENANT-A-001'),
    0::bigint,
    'Tenant B cannot see Tenant A farmer'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.organisations),
    1::bigint,
    'Tenant B can see only its own organisation'
);

SELECT * FROM extensions.finish();

ROLLBACK;
