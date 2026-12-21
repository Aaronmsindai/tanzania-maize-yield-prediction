BEGIN;

SELECT plan(8);

SELECT extensions.has_table('public', 'loan_applications', 'loan applications table exists after the empty-project install');
SELECT extensions.has_table('public', 'farmers', 'farmers table exists after the empty-project install');
SELECT extensions.has_table('public', 'loans', 'loans table exists after the empty-project install');
SELECT extensions.has_table('public', 'repayment_schedule', 'repayment schedule table exists after the empty-project install');
SELECT extensions.has_table('public', 'loan_payments', 'loan payments table exists after the empty-project install');
SELECT extensions.has_table('public', 'application_decision_history', 'decision history table exists after the empty-project install');

SELECT extensions.ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.farmers'::regclass),
  'farmers remain protected by row level security'
);

SELECT extensions.ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.loan_payments'::regclass),
  'loan payments remain protected by row level security'
);

SELECT * FROM finish();

ROLLBACK;
