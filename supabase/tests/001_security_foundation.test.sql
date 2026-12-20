BEGIN;

SELECT plan(30);

-- 1. Required organisation-scoped tables exist.

SELECT extensions.has_table('application_decision_history', 'public');
SELECT extensions.has_table('farmers', 'public');
SELECT extensions.has_table('loan_applications', 'public');
SELECT extensions.has_table('loan_payments', 'public');
SELECT extensions.has_table('loans', 'public');
SELECT extensions.has_table('organisation_join_requests', 'public');
SELECT extensions.has_table('organisation_members', 'public');
SELECT extensions.has_table('organisations', 'public');
SELECT extensions.has_table('profiles', 'public');
SELECT extensions.has_table('repayment_schedule', 'public');

-- 2. Row Level Security is enabled on every required table.

SELECT extensions.ok(
    (SELECT relrowsecurity FROM pg_class
     WHERE oid = 'public.application_decision_history'::regclass),
    'RLS enabled on application_decision_history'
);

SELECT extensions.ok(
    (SELECT relrowsecurity FROM pg_class
     WHERE oid = 'public.farmers'::regclass),
    'RLS enabled on farmers'
);

SELECT extensions.ok(
    (SELECT relrowsecurity FROM pg_class
     WHERE oid = 'public.loan_applications'::regclass),
    'RLS enabled on loan_applications'
);

SELECT extensions.ok(
    (SELECT relrowsecurity FROM pg_class
     WHERE oid = 'public.loan_payments'::regclass),
    'RLS enabled on loan_payments'
);

SELECT extensions.ok(
    (SELECT relrowsecurity FROM pg_class
     WHERE oid = 'public.loans'::regclass),
    'RLS enabled on loans'
);

SELECT extensions.ok(
    (SELECT relrowsecurity FROM pg_class
     WHERE oid = 'public.organisation_join_requests'::regclass),
    'RLS enabled on organisation_join_requests'
);

SELECT extensions.ok(
    (SELECT relrowsecurity FROM pg_class
     WHERE oid = 'public.organisation_members'::regclass),
    'RLS enabled on organisation_members'
);

SELECT extensions.ok(
    (SELECT relrowsecurity FROM pg_class
     WHERE oid = 'public.organisations'::regclass),
    'RLS enabled on organisations'
);

SELECT extensions.ok(
    (SELECT relrowsecurity FROM pg_class
     WHERE oid = 'public.profiles'::regclass),
    'RLS enabled on profiles'
);

SELECT extensions.ok(
    (SELECT relrowsecurity FROM pg_class
     WHERE oid = 'public.repayment_schedule'::regclass),
    'RLS enabled on repayment_schedule'
);

-- 3. Every required table has at least one RLS policy.

SELECT extensions.ok(
    EXISTS (SELECT 1 FROM pg_policy
            WHERE polrelid = 'public.application_decision_history'::regclass),
    'RLS policy exists on application_decision_history'
);

SELECT extensions.ok(
    EXISTS (SELECT 1 FROM pg_policy
            WHERE polrelid = 'public.farmers'::regclass),
    'RLS policy exists on farmers'
);

SELECT extensions.ok(
    EXISTS (SELECT 1 FROM pg_policy
            WHERE polrelid = 'public.loan_applications'::regclass),
    'RLS policy exists on loan_applications'
);

SELECT extensions.ok(
    EXISTS (SELECT 1 FROM pg_policy
            WHERE polrelid = 'public.loan_payments'::regclass),
    'RLS policy exists on loan_payments'
);

SELECT extensions.ok(
    EXISTS (SELECT 1 FROM pg_policy
            WHERE polrelid = 'public.loans'::regclass),
    'RLS policy exists on loans'
);

SELECT extensions.ok(
    EXISTS (SELECT 1 FROM pg_policy
            WHERE polrelid = 'public.organisation_join_requests'::regclass),
    'RLS policy exists on organisation_join_requests'
);

SELECT extensions.ok(
    EXISTS (SELECT 1 FROM pg_policy
            WHERE polrelid = 'public.organisation_members'::regclass),
    'RLS policy exists on organisation_members'
);

SELECT extensions.ok(
    EXISTS (SELECT 1 FROM pg_policy
            WHERE polrelid = 'public.organisations'::regclass),
    'RLS policy exists on organisations'
);

SELECT extensions.ok(
    EXISTS (SELECT 1 FROM pg_policy
            WHERE polrelid = 'public.profiles'::regclass),
    'RLS policy exists on profiles'
);

SELECT extensions.ok(
    EXISTS (SELECT 1 FROM pg_policy
            WHERE polrelid = 'public.repayment_schedule'::regclass),
    'RLS policy exists on repayment_schedule'
);

SELECT * FROM extensions.finish();

ROLLBACK;
