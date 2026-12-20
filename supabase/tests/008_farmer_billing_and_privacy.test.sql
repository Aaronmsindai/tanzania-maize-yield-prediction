BEGIN;

SELECT extensions.plan(10);

SELECT extensions.ok(
    to_regclass('public.farmer_accounts') IS NOT NULL,
    'Independent farmer accounts table exists'
);

SELECT extensions.ok(
    to_regclass('public.farmer_organisation_links') IS NOT NULL,
    'Farmer organisation links table exists'
);

SELECT extensions.ok(
    to_regclass('public.billing_payments') IS NOT NULL,
    'Subscription billing payments table exists'
);

SELECT extensions.ok(
    to_regclass('public.loan_payments') IS NOT NULL,
    'Agricultural loan payments table remains separate'
);

SELECT extensions.is(
    has_table_privilege('authenticated', 'public.farmer_accounts', 'INSERT'),
    false,
    'Authenticated users cannot directly insert farmer accounts'
);

SELECT extensions.is(
    has_table_privilege('authenticated', 'public.farmer_kyc', 'UPDATE'),
    false,
    'Authenticated users cannot directly update farmer KYC'
);

SELECT extensions.is(
    has_table_privilege('authenticated', 'public.billing_payments', 'INSERT'),
    false,
    'Authenticated users cannot directly insert subscription payments'
);

SELECT extensions.is(
    has_table_privilege('authenticated', 'public.audit_events', 'INSERT'),
    false,
    'Authenticated users cannot directly insert audit events'
);

SELECT extensions.ok(
    EXISTS (
        SELECT 1
        FROM pg_proc
        WHERE proname = 'respond_to_farmer_link_invitation'
    ),
    'Farmer invitation response function exists'
);

SELECT extensions.ok(
    EXISTS (
        SELECT 1
        FROM pg_proc
        WHERE proname = 'get_farmer_portal_loans'
    ),
    'Farmer portal loan function exists'
);

SELECT * FROM extensions.finish();

ROLLBACK;
