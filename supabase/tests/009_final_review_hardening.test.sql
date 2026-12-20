BEGIN;

SELECT extensions.plan(8);

SELECT extensions.ok(
    NOT EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname = 'organisation_join_requests_one_pending_per_user'
    ),
    'Global pending join-request uniqueness is removed'
);

SELECT extensions.ok(
    EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname = 'organisation_join_requests_one_pending'
    ),
    'Pending join requests remain unique per organisation'
);

SELECT extensions.ok(
    EXISTS (
        SELECT 1
        FROM pg_proc
        WHERE proname = 'register_organisation_farmer'
    ),
    'Organisation farmer registration function exists'
);

SELECT extensions.ok(
    EXISTS (
        SELECT 1
        FROM pg_proc
        WHERE proname = 'record_subscription_payment'
    ),
    'Subscription payment recording function exists'
);

SELECT extensions.is(
    has_table_privilege('authenticated', 'public.billing_payments', 'INSERT'),
    false,
    'Authenticated users cannot directly insert subscription payments'
);

SELECT extensions.is(
    has_table_privilege('authenticated', 'public.loan_payments', 'INSERT'),
    false,
    'Authenticated users cannot directly insert loan repayments'
);

SELECT extensions.is(
    has_function_privilege(
        'authenticated',
        'public.record_subscription_payment(uuid,numeric,text,text)',
        'EXECUTE'
    ),
    true,
    'Authenticated users can call the platform-checked payment function'
);

SELECT extensions.is(
    has_function_privilege(
        'anon',
        'public.record_subscription_payment(uuid,numeric,text,text)',
        'EXECUTE'
    ),
    false,
    'Anonymous users cannot record subscription payments'
);

SELECT * FROM extensions.finish();

ROLLBACK;
